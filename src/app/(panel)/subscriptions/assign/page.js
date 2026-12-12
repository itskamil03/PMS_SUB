'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Checkbox, FormControlLabel, InputAdornment, MenuItem, Skeleton, TextField, Typography } from '@mui/material';
import { ArrowRight, Check, CheckCircle2, ClipboardList, Mail, Phone, UserRound, KeyRound, Send, Eye, Building2, CalendarDays, Plus, Rocket, Layers, Users, Database, FolderKanban } from 'lucide-react';
import { PageHeader, Panel } from '@/components/ui';
import { Field, Grid } from '@/components/Form';
import { CopyKey, InfoRow, PlanChip, StepTitle, planTheme } from '@/components/common';
import { StatusChip } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { addMonths, fmtDate, inr, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const PERIODS = [[1, 'Monthly (1 Month)'], [3, 'Quarterly (3 Months)'], [6, 'Half-yearly (6 Months)'], [12, 'Annual (12 Months)'], [24, '24 Months'], [36, '36 Months']];

function Assign() {
  const router = useRouter();
  const toast = useToast();
  const sp = useSearchParams();
  const preset = sp.get('company') || '';
  const companies = useApi('/companies');
  const plans = useApi('/plans');
  const [v, setV] = useState({ company: preset, plan: sp.get('plan') || '', months: Number(sp.get('months')) || 12, start_date: sp.get('start') || localDate(), max_users: '', max_projects: '', storage_gb: '', activation_limit: 1, send_email: true, generate_invoice: true, renewal_reminder: true, reminder_days: 15, auto_renew: false, generate_key: false, notes: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [step, setStep] = useState(preset ? 2 : 1);

  const eligible = useMemo(() => (companies.data || []).filter((c) => ['No subscription', 'Expired'].includes(c.subscription_status) || String(c.id) === String(preset)), [companies.data, preset]);
  const company = (companies.data || []).find((c) => String(c.id) === String(v.company));
  const plan = (plans.data || []).find((p) => String(p.id) === String(v.plan));
  const end = plan && v.start_date ? addMonths(v.start_date, Number(v.months) || 12) : '';
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };

  // choosing a plan fills its limits; the admin can still change them.
  useEffect(() => { if (plan) setV((s) => ({ ...s, max_users: plan.max_users, max_projects: plan.max_projects, storage_gb: plan.storage_gb })); }, [plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const validate = (upTo) => {
    const er = {};
    if (!v.company) er.company = 'Choose a company';
    if (upTo >= 2) {
      if (!v.plan) er.plan = 'Choose a plan';
      if (plan) for (const [k, lim, l] of [['max_users', plan.max_users, 'Max users'], ['max_projects', plan.max_projects, 'Max projects'], ['storage_gb', plan.storage_gb, 'Storage']]) { if (!(Number(v[k]) > 0)) er[k] = `${l} must be above zero`; else if (Number(v[k]) > lim) er[k] = `Plan limit is ${lim}`; }
    }
    setErrors(er);
    return !Object.keys(er).length;
  };
  const next = () => { if (validate(step)) setStep(step + 1); };
  const submit = async (openKey) => {
    if (!validate(2)) { setStep(!v.company ? 1 : 2); return; }
    setBusy(true);
    try {
      const res = await api.post('/subscriptions', { company: Number(v.company), plan: Number(v.plan), start_date: v.start_date, end_date: end, max_users: Number(v.max_users), max_projects: Number(v.max_projects), storage_gb: Number(v.storage_gb), activation_limit: Number(v.activation_limit), send_email: v.send_email, generate_invoice: v.generate_invoice, renewal_reminder: v.renewal_reminder, reminder_days: Number(v.reminder_days), auto_renew: v.auto_renew, notes: v.notes });
      if (openKey || v.generate_key) { toast.success('Subscription assigned'); router.push(`/licences/generate?company=${v.company}`); return; }
      setResult(res);
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };

  if (result) {
    const { licence, invoice, subscription } = result;
    const steps = [['Company Registered', 'Company details added in the system.'], ['Subscription Assigned', 'Plan, validity and limits configured.'], ['Activation Key Generated', 'Unique key generated automatically.'], [v.send_email ? 'Email Sent to Company' : 'Email Not Sent', v.send_email ? 'Activation key and subscription details emailed.' : 'Send it from the Licences page.']];
    return (
      <Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', p: 2, mb: 2, borderRadius: '12px', bgcolor: '#E3F7EA', border: '1px solid #BFE7CD' }}>
          <CheckCircle2 size={36} color="#15803D" />
          <Box><Typography sx={{ fontSize: 16.5, fontWeight: 600 }}>Subscription Assigned &amp; Activation Key Generated</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>The subscription has been successfully assigned. {v.send_email ? `The activation key has been sent to ${company?.email} automatically.` : 'The key was not emailed; send it from the Licences page.'}</Typography></Box>
        </Box>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 340px' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Building2 size={19} color="#1557D6" />Company Information</Box>} actions={<Button size="small" variant="outlined" startIcon={<Eye size={15} />} onClick={() => router.push(`/companies/${subscription.company}`)}>View Company</Button>}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, columnGap: 3 }}>
                <InfoRow label="Company Name">{subscription.company_name}</InfoRow><InfoRow label="Contact Person">{company?.contact_name}</InfoRow>
                <InfoRow label="Company ID">{subscription.company_code}</InfoRow><InfoRow label="Email">{company?.email}</InfoRow>
                <InfoRow label="Industry">{company?.industry}</InfoRow><InfoRow label="Mobile">{company?.phone}</InfoRow>
              </Box>
            </Panel>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={19} color="#1557D6" />Subscription Details</Box>}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', px: 1.5, py: 1, borderRadius: '10px', bgcolor: planTheme(subscription.plan_name).soft }}><Typography sx={{ fontWeight: 600 }}>{subscription.plan_name} Plan</Typography><StatusChip status={subscription.status} /></Box>
                <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Validity Period</Typography><Typography sx={{ fontSize: 13 }}>{fmtDate(subscription.start_date)} – {fmtDate(subscription.end_date)}</Typography></Box>
                <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Users</Typography><Typography sx={{ fontWeight: 600 }}>{subscription.max_users}</Typography></Box>
                <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Projects</Typography><Typography sx={{ fontWeight: 600 }}>{subscription.max_projects}</Typography></Box>
                <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Storage</Typography><Typography sx={{ fontWeight: 600 }}>{subscription.storage_gb} GB</Typography></Box>
              </Box>
            </Panel>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><KeyRound size={19} color="#1557D6" />Activation Key <Box component="span" sx={{ fontWeight: 400, fontSize: 12.5, color: neutral[600] }}>(Automatically Generated)</Box></Box>}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr' } }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.75, bgcolor: '#EAF1FE', borderRadius: '10px', mb: 1.5 }}><CopyKey value={licence.key} size="lg" /><StatusChip status="Generated" /></Box>
                  <InfoRow label="Generated By">System (Auto)</InfoRow>
                  <InfoRow label="Email Delivery">{v.send_email ? `Sent to ${company?.email}` : 'Not sent'}</InfoRow>
                  {invoice && <InfoRow label="Invoice">{invoice.number} · {inr(invoice.total)} (due {fmtDate(invoice.due_date)})</InfoRow>}
                  <InfoRow label="Activations allowed">{licence.activation_limit}</InfoRow>
                </Box>
                <Box sx={{ p: 2, borderRadius: '10px', bgcolor: '#E8F6EE', border: '1px solid #CBEBD7' }}>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', fontWeight: 600, color: '#15803D' }}><Mail size={18} />{v.send_email ? 'Email Sent Successfully' : 'Email not sent'}</Box>
                  <Typography variant="body2" sx={{ color: neutral[700], my: 1 }}>Activation key and subscription details {v.send_email ? 'have been sent to' : 'can be sent to'} the company&apos;s registered email.</Typography>
                  <Button fullWidth variant="outlined" startIcon={<Send size={15} />} sx={{ bgcolor: '#fff' }} onClick={async () => { try { await api.post(`/licences/${licence.id}/resend`); toast.success('Email sent'); } catch (e) { toast.error(getErrorMessage(e)); } }}>Resend Email</Button>
                </Box>
              </Box>
            </Panel>
          </Box>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Panel title="Activation Workflow (Automatic)">
              {steps.map(([t, d]) => <Box key={t} sx={{ display: 'flex', gap: 1.25, p: 1.25, mb: 0.75, borderRadius: '10px', bgcolor: '#EAF7EF' }}><CheckCircle2 size={22} color="#15803D" style={{ flexShrink: 0 }} /><Box><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{t}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>{d}</Typography></Box></Box>)}
              <Box sx={{ display: 'flex', gap: 1.25, p: 1.25, borderRadius: '10px', bgcolor: '#EEE7FC' }}><Rocket size={22} color="#6D3FD6" style={{ flexShrink: 0 }} /><Box><Typography sx={{ fontWeight: 500, fontSize: 13, color: '#6D3FD6' }}>Client Activation</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Company enters the key in the software and the product activates automatically.</Typography></Box></Box>
            </Panel>
            <Panel title="Quick Actions">
              <Box sx={{ display: 'grid', gap: 1 }}>
                <Button variant="outlined" startIcon={<Eye size={16} />} onClick={() => router.push('/licences')} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Licence Details</Button>
                <Button variant="outlined" onClick={() => window.print()} sx={{ color: neutral[900], borderColor: neutral[200] }}>Print Licence</Button>
                <Button variant="contained" onClick={() => router.push('/subscriptions/assign')}>Assign Another</Button>
              </Box>
            </Panel>
          </Box>
        </Box>
      </Box>
    );
  }

  const STEPS = ['Company Details', 'Subscription & Limits', 'Review & Assign'];
  const Stepper = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 2, mb: 2, bgcolor: '#fff', borderRadius: '14px', border: `1px solid ${neutral[100]}` }}>
      {STEPS.map((t, i) => (
        <Box key={t} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: i < 2 ? 1 : 'none' }}>
          <Box onClick={() => i + 1 < step && setStep(i + 1)} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, cursor: i + 1 < step ? 'pointer' : 'default' }}>
            <Box sx={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 13, flexShrink: 0, bgcolor: step >= i + 1 ? '#1557D6' : '#fff', color: step >= i + 1 ? '#fff' : neutral[500], border: `2px solid ${step >= i + 1 ? '#1557D6' : neutral[200]}` }}>{step > i + 1 ? <Check size={16} /> : i + 1}</Box>
            <Typography sx={{ fontWeight: 500, fontSize: 13.5, color: step === i + 1 ? '#1557D6' : neutral[700], whiteSpace: 'nowrap' }}>{t}</Typography>
          </Box>
          {i < 2 && <Box sx={{ flex: 1, height: 2, bgcolor: step > i + 1 ? '#1557D6' : neutral[100], mx: 1 }} />}
        </Box>
      ))}
    </Box>
  );
  const limits = [['max_users', 'Max Users', Users, plan?.max_users, ''], ['max_projects', 'Max Projects', FolderKanban, plan?.max_projects, ''], ['storage_gb', 'Storage Limit (GB)', Database, plan?.storage_gb, ' GB']];
  const adorn = (Icon) => ({ input: { startAdornment: <InputAdornment position="start"><Icon size={16} color={neutral[500]} /></InputAdornment> } });
  const periodLabel = `${Number(v.months) === 12 ? 'Annual' : Number(v.months) === 1 ? 'Monthly' : `${v.months} Months`} (${v.months} Month${Number(v.months) === 1 ? '' : 's'})`;

  const stepCompany = (
    <Panel title={<StepTitle n={1}>Company Details</StepTitle>}>
      {companies.loading ? <Skeleton height={56} /> : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr auto' }, alignItems: 'start' }}>
            <Field name="company" label="Select Company" select required value={v.company} onChange={set} errors={errors} slotProps={adorn(Building2)} helper={eligible.length ? 'Only companies without a running subscription are listed. Use Renewals to extend one.' : 'Every company already has a subscription. Add a new company first.'}>
              {eligible.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.name} ({c.code})</MenuItem>)}
            </Field>
            <Button variant="outlined" startIcon={<Plus size={16} />} onClick={() => router.push('/companies/new')} sx={{ mt: 2.9, color: '#1557D6' }}>Add New Company</Button>
          </Box>
          <Grid cols={3}>
            <Field name="contact" label="Contact Person" value={company?.contact_name || ''} onChange={() => {}} disabled slotProps={adorn(UserRound)} />
            <Field name="email" label="Email" value={company?.email || ''} onChange={() => {}} disabled slotProps={adorn(Mail)} />
            <Field name="mobile" label="Mobile" value={company?.phone || ''} onChange={() => {}} disabled slotProps={adorn(Phone)} />
          </Grid>
        </Box>
      )}
    </Panel>
  );
  const stepPlan = (
    <>
      <Panel title={<StepTitle n={2}>Subscription &amp; Limits</StepTitle>}>
        {plans.loading ? <Skeleton height={120} /> : (
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1.4fr' }, alignItems: 'start' }}>
              <Field name="plan" label="Select Plan" select required value={v.plan} onChange={set} errors={errors} slotProps={adorn(Layers)}>
                {(plans.data || []).filter((p) => p.active).map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name} ({inr(p.price)} / {p.billing === 'Monthly' ? 'month' : 'year'})</MenuItem>)}
              </Field>
              <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#F3EEFC' }}>
                <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Plan Includes</Typography>
                {plan ? <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.4 }}>{plan.modules.map((m) => <Box key={m} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5 }}><CheckCircle2 size={14} color="#15803D" />{m}</Box>)}{!plan.modules.length && <Typography variant="body2">No modules listed.</Typography>}</Box> : <Typography variant="body2" sx={{ color: neutral[500] }}>Choose a plan to see what it includes.</Typography>}
              </Box>
            </Box>
            {plan && (
              <>
                <Grid cols={3}>
                  <Field name="months" label="Subscription Period" select value={v.months} onChange={set} errors={errors}>{PERIODS.map(([m, l]) => <MenuItem key={m} value={m}>{l}</MenuItem>)}</Field>
                  <Field name="start_date" label="Start Date" type="date" required value={v.start_date} onChange={set} errors={errors} />
                  <Field name="end_date" label="End Date" type="date" value={end} onChange={() => {}} disabled />
                </Grid>
                <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#EEF3FB' }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 1 }}>Plan Limits <Box component="span" sx={{ fontWeight: 400, color: neutral[600] }}>(You can lower them for this company)</Box></Typography>
                  <Grid cols={3}>{limits.map(([k, l, , lim, unit]) => <Field key={k} name={k} label={l} type="number" required value={v[k]} onChange={set} errors={errors} helper={`(Plan Limit: ${Number(lim).toLocaleString('en-IN')}${unit})`} />)}</Grid>
                </Box>
              </>
            )}
          </Box>
        )}
      </Panel>
      <Panel title={<StepTitle n={3}>Additional Options</StepTitle>}>
        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', md: '1.3fr 1fr 1fr' }, alignItems: 'start' }}>
          <FormControlLabel control={<Checkbox checked={v.send_email} onChange={(e) => set('send_email', e.target.checked)} />} label={<Typography variant="body2">Send activation key &amp; subscription details to company email (Automatic)</Typography>} />
          <Box>
            <FormControlLabel control={<Checkbox checked={v.renewal_reminder} onChange={(e) => set('renewal_reminder', e.target.checked)} />} label={<Typography variant="body2">Enable renewal reminder</Typography>} />
            <TextField select size="small" disabled={!v.renewal_reminder} value={v.reminder_days} onChange={(e) => set('reminder_days', e.target.value)} sx={{ ml: 4, width: 200 }}>{[7, 15, 30, 45].map((d) => <MenuItem key={d} value={d}>{d} Days Before Expiry</MenuItem>)}</TextField>
          </Box>
          <FormControlLabel control={<Checkbox checked={v.auto_renew} onChange={(e) => set('auto_renew', e.target.checked)} />} label={<Typography variant="body2">Enable auto-renewal (Optional)</Typography>} />
        </Box>
        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', md: '1.3fr 1fr 1fr' }, alignItems: 'start' }}>
          <FormControlLabel control={<Checkbox checked={v.generate_key} onChange={(e) => set('generate_key', e.target.checked)} />} label={<Typography variant="body2">Generate Activation Key now (opens the key screen to choose key type &amp; validity)</Typography>} />
          <FormControlLabel control={<Checkbox checked={v.generate_invoice} onChange={(e) => set('generate_invoice', e.target.checked)} />} label={<Typography variant="body2">Create the first invoice (with GST)</Typography>} />
        </Box>
        <Grid cols={2} sx={{ mt: 1.5 }}>
          <Field name="activation_limit" label="Activations allowed" type="number" value={v.activation_limit} onChange={set} errors={errors} helper="How many installations may use this key" />
          <Field name="notes" label="Notes (Optional)" multiline rows={2} value={v.notes} onChange={set} errors={errors} />
        </Grid>
      </Panel>
    </>
  );
  const Rv = ({ title, children }) => <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#F6F8FC' }}><Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.5 }}>{title}</Typography>{children}</Box>;
  const yn = (b) => (b ? 'Yes' : 'No');
  const stepReview = (
    <Panel title={<StepTitle n={3}>Review &amp; Assign</StepTitle>} description="Check everything below. Use Back to change anything, then assign the subscription.">
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Rv title="Company">
          <InfoRow label="Company">{company?.name}</InfoRow><InfoRow label="Company ID">{company?.code}</InfoRow><InfoRow label="Contact Person">{company?.contact_name}</InfoRow><InfoRow label="Email">{company?.email}</InfoRow><InfoRow label="Mobile">{company?.phone}</InfoRow>
        </Rv>
        <Rv title="Subscription">
          <InfoRow label="Plan">{plan ? <PlanChip name={plan.name} /> : ''}</InfoRow><InfoRow label="Billing Type">{periodLabel}</InfoRow><InfoRow label="Start Date">{fmtDate(v.start_date)}</InfoRow><InfoRow label="End Date">{end ? fmtDate(end) : ''}</InfoRow><InfoRow label="Plan Price">{plan ? `${inr(plan.price)} + GST` : ''}</InfoRow>
        </Rv>
        <Rv title="Limits for this company">
          <InfoRow label="Max Users">{v.max_users}</InfoRow><InfoRow label="Max Projects">{v.max_projects}</InfoRow><InfoRow label="Storage">{v.storage_gb} GB</InfoRow><InfoRow label="Activations allowed">{v.activation_limit}</InfoRow>
        </Rv>
        <Rv title="Options">
          <InfoRow label="Email key to company">{yn(v.send_email)}</InfoRow><InfoRow label="Renewal reminder">{v.renewal_reminder ? `${v.reminder_days} days before expiry` : 'No'}</InfoRow><InfoRow label="Auto-renewal">{yn(v.auto_renew)}</InfoRow><InfoRow label="First invoice">{yn(v.generate_invoice)}</InfoRow><InfoRow label="Open key screen after">{yn(v.generate_key)}</InfoRow>
        </Rv>
        {v.notes && <Box sx={{ gridColumn: { md: '1 / -1' } }}><Rv title="Notes"><Typography variant="body2">{v.notes}</Typography></Rv></Box>}
      </Box>
    </Panel>
  );
  return (
    <Box>
      {Stepper}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 340px' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          {step === 1 && stepCompany}
          {step === 2 && stepPlan}
          {step === 3 && stepReview}
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
            <Button variant="outlined" onClick={() => (step === 1 ? router.push('/companies') : setStep(step - 1))} disabled={busy} sx={{ bgcolor: '#fff', color: neutral[900], borderColor: neutral[200] }}>{step === 1 ? 'Cancel' : 'Back'}</Button>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {step < 3 && <Button variant="contained" endIcon={<ArrowRight size={16} />} onClick={next}>Next</Button>}
              {step === 3 && <Button variant="outlined" startIcon={<KeyRound size={16} />} onClick={() => submit(true)} disabled={busy} sx={{ bgcolor: '#fff', color: neutral[900], borderColor: neutral[200] }}>Save &amp; Generate Key</Button>}
              {step === 3 && <Button variant="contained" onClick={() => submit(false)} disabled={busy}>{busy ? 'Assigning…' : 'Assign Subscription'}</Button>}
            </Box>
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gap: 2, position: { lg: 'sticky' }, top: { lg: 0 } }}>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><ClipboardList size={19} color="#1557D6" />Assignment Summary</Box>}>
            <InfoRow label="Company">{company?.name}</InfoRow>
            <InfoRow label="Company ID">{company?.code}</InfoRow>
            <InfoRow label="Selected Plan">{plan ? <PlanChip name={plan.name} /> : ''}</InfoRow>
            {plan && <InfoRow label="Billing Type">{periodLabel}</InfoRow>}
            {plan && <InfoRow label="Start Date">{v.start_date ? fmtDate(v.start_date) : ''}</InfoRow>}
            {plan && <InfoRow label="End Date">{end ? fmtDate(end) : ''}</InfoRow>}
            {plan && <InfoRow label="Plan Price">{`${inr(plan.price)} + GST`}</InfoRow>}
            {plan && (
              <>
                <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', bgcolor: '#F1F5FB' }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Plan Limits</Typography>
                  {[[Users, 'Max Users', v.max_users], [FolderKanban, 'Max Projects', v.max_projects], [Database, 'Storage', `${v.storage_gb} GB`]].map(([I, l, x]) => <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4, fontSize: 12.5 }}><I size={16} color={neutral[600]} />{l}<Box sx={{ ml: 'auto', fontWeight: 500 }}>{x}</Box></Box>)}
                </Box>
                {plan.modules.length > 0 && (
                  <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', bgcolor: '#F1F5FB' }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Included Modules</Typography>
                    {plan.modules.map((m) => <Box key={m} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.25, fontSize: 12.5 }}><CheckCircle2 size={14} color="#15803D" />{m}</Box>)}
                  </Box>
                )}
              </>
            )}
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><KeyRound size={19} color="#15803D" />What Happens Next?</Box>} sx={{ bgcolor: '#F0F9F3' }}>
            {['Subscription will be assigned to the company.', 'A unique activation key will be generated automatically.', v.send_email ? "The key and subscription details will be sent to the company's registered email." : 'The key will not be emailed; you can send it later from Licences.', 'The company can activate the software by entering the key in their application.'].map((t) => <Box key={t} sx={{ display: 'flex', gap: 1, py: 0.5, fontSize: 12.5 }}><CheckCircle2 size={17} color="#15803D" style={{ flexShrink: 0, marginTop: 2 }} />{t}</Box>)}
          </Panel>
        </Box>
      </Box>
    </Box>
  );
}

export default function AssignPage() {
  return (
    <>
      <PageHeader title="Assign Subscription to Company" description="Assign a subscription plan to a registered company. The activation key will be generated and emailed automatically." icon={CalendarDays} />
      <Suspense><Assign /></Suspense>
    </>
  );
}
