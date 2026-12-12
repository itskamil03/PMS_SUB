'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Radio, Skeleton, TextField, Typography } from '@mui/material';
import { Building2, CalendarDays, CheckCircle2, Circle, Database, Download, Eye, FileText, KeyRound, Layers, Mail, Phone, Printer, Rocket, Send, Settings, ShieldCheck, Users, FolderKanban, BarChart3, UserRound, Zap } from 'lucide-react';
import { PageHeader, Panel, StatusChip } from '@/components/ui';
import { CopyKey, PlanChip, StepTitle, planTheme } from '@/components/common';
import { Field } from '@/components/Form';
import { useApi } from '@/hooks/useApi';
import { useConfig } from '@/hooks/useConfig';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import LicenceSheet from '../_Sheet';

const KEY_TYPES = [['Standard', 'Standard Key', '(Recommended)'], ['Hardware Bound', 'Hardware Bound Key', '(Lock to device/server)'], ['Domain Bound', 'Domain Bound Key', '(For specific domain)']];
const ENVIRONMENTS = ['Production', 'Staging', 'Development'];
const DEPLOYMENTS = ['Cloud / SaaS', 'On-Premise', 'Hybrid'];
const GRACE_DAYS = [3, 7, 14, 30];
const VALIDITY = [['subscription', 'Same as subscription'], [1, '1 Month'], [3, '3 Months'], [6, '6 Months'], [12, '12 Months (Annual)']];
const MODES = [['online', 'Online (re-validates periodically)'], ['offline', 'Offline (grace period, no re-validation)']];

const card = { p: 2, borderRadius: '14px', bgcolor: '#fff', border: `1px solid ${neutral[100]}`, boxShadow: '0 2px 8px rgba(15,40,100,0.05)' };
const outlineBtn = { color: neutral[900], borderColor: neutral[200], bgcolor: '#fff' };
const KV = ({ icon: I, label, children }) => (
  <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', py: 0.5, minWidth: 0 }}>
    {I && <I size={16} color="#1557D6" style={{ flexShrink: 0 }} />}
    <Typography variant="body2" sx={{ color: neutral[600], width: 112, flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 500, minWidth: 0, wordBreak: 'break-word' }}>{children || '—'}</Typography>
  </Box>
);
const monthsBetween = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / (86400000 * 30.4)));

/** Mockup 021: licence generated and delivered. */
function Delivered({ lic, company, onResend, onSheet, router, canManage }) {
  const sent = lic.email_status === 'Sent';
  const activated = Number(lic.activations) > 0;
  const steps = [
    ['Company Registered', 'Company details added in the system.', true],
    ['Subscription Assigned', 'Plan, validity and limits configured.', true],
    ['Activation Key Generated', 'Unique key generated automatically.', true],
    [sent ? 'Email Sent to Company' : 'Email Not Sent', sent ? 'Activation key and subscription details emailed.' : 'Send the key with the Send Key button.', sent],
    ['Client Activation', activated ? 'The company has activated the software.' : 'Company enters the key in the software and the product activates automatically.', activated],
  ];
  const t = planTheme(lic.plan_name);
  const keyTypeLabel = lic.key_type === 'Standard' ? 'Standard Key' : `${lic.key_type} Key`;
  const emailTo = lic.emailed_to || company?.email;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', p: 2, borderRadius: '14px', bgcolor: '#E8F6EE', border: '1px solid #BFE5CD' }}>
        <CheckCircle2 size={38} color="#15803D" style={{ flexShrink: 0 }} />
        <Box><Typography sx={{ fontSize: 17, fontWeight: 600 }}>Subscription Assigned &amp; Activation Key Generated</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>The activation key has been generated{sent ? ` and sent to the company's registered email (${emailTo}).` : '. It has not been emailed yet; use Send Key to Company.'}</Typography></Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 340px' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <Box sx={card}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center' }}><Building2 size={19} color="#1557D6" />Company Information</Typography>
              <Button size="small" variant="outlined" startIcon={<Eye size={15} />} onClick={() => router.push(`/companies/${lic.company}`)} sx={outlineBtn}>View Company</Button>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, columnGap: 3 }}>
              <Box><KV label="Company Name">{lic.company_name}</KV><KV label="Company ID">{lic.company_code}</KV><KV label="Industry">{company?.industry}</KV></Box>
              <Box sx={{ borderLeft: { md: `1px solid ${neutral[100]}` }, pl: { md: 3 } }}><KV icon={UserRound} label="Contact Person">{company?.contact_name}</KV><KV icon={Mail} label="Email">{company?.email}</KV><KV icon={Phone} label="Mobile">{company?.phone}</KV></Box>
            </Box>
          </Box>
          <Box sx={card}>
            <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}><Layers size={19} color="#1557D6" />Subscription Details</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 1.5, '& > *:not(:first-of-type)': { pl: 2.5, ml: 2.5, borderLeft: `1px solid ${neutral[200]}` } }}>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', px: 1.5, py: 1, borderRadius: '10px', background: t.band }}><Layers size={22} color={t.fg} /><Typography sx={{ fontWeight: 600 }}>{lic.plan_name} Plan</Typography><StatusChip status={lic.status === 'Activated' ? 'Active' : lic.status} /></Box>
              <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Validity Period</Typography><Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>{fmtDate(lic.start_date)} – {fmtDate(lic.end_date)}</Typography><Typography variant="caption" sx={{ color: neutral[600] }}>({monthsBetween(lic.start_date, lic.end_date)} Months)</Typography></Box>
              <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Users</Typography><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{lic.max_users}</Typography></Box>
              <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Projects</Typography><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{lic.max_projects}</Typography></Box>
              <Box><Typography variant="caption" sx={{ color: neutral[600] }}>Storage</Typography><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{lic.storage_gb} GB</Typography></Box>
            </Box>
          </Box>
          <Box sx={card}>
            <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}><KeyRound size={19} color="#1557D6" />Activation Key <Box component="span" sx={{ fontWeight: 400, color: neutral[600] }}>(Automatically Generated)</Box></Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr' } }}>
              <Box>
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
                  <Box sx={{ px: 2, py: 1, borderRadius: '10px', bgcolor: '#EEF2FB' }}><CopyKey value={lic.key} size="lg" /></Box>
                  <StatusChip status="Generated" tone="green" />
                </Box>
                <KV icon={CalendarDays} label="Generated On">{fmtDateTime(lic.generated_at || lic.key_issued_at)}</KV>
                <KV icon={UserRound} label="Generated By">{lic.generated_by || 'Not recorded'}</KV>
                <KV icon={Mail} label="Email Delivery">{sent ? `Sent to ${emailTo}${lic.emailed_at ? ` on ${fmtDate(lic.emailed_at)}` : ''}` : 'Not sent'}</KV>
              </Box>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: sent ? '#E8F6EE' : '#FEF3E2' }}>
                <Typography sx={{ fontWeight: 600, display: 'flex', gap: 1, alignItems: 'center', color: sent ? '#15803D' : '#B45309' }}><Mail size={18} />{sent ? 'Email Sent Successfully' : 'Email Not Sent'}</Typography>
                <Typography variant="body2" sx={{ color: neutral[700], my: 1 }}>{sent ? "Activation key and subscription details have been sent to the company's registered email." : "The key has not been emailed to the company yet."}</Typography>
                {canManage && <Button fullWidth variant="outlined" startIcon={<Send size={15} />} onClick={onResend} sx={outlineBtn}>{sent ? 'Resend Email' : 'Send Email'}</Button>}
              </Box>
            </Box>
          </Box>
          <Box sx={card}>
            <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}><Settings size={19} color="#1557D6" />Licence Configuration</Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
              {[['Activation Limit', `${lic.activation_limit} Device${lic.activation_limit === 1 ? '' : 's'}`], ['Key Type', keyTypeLabel], ['Deployment Type', lic.deployment_type], ['Environment', lic.environment]].map(([l, x]) => <Box key={l}><Typography variant="caption" sx={{ color: neutral[600] }}>{l}</Typography><Typography sx={{ fontSize: 13, fontWeight: 500 }}>{x}</Typography></Box>)}
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: 13.5, display: 'flex', gap: 1, alignItems: 'center', mt: 2, mb: 0.5 }}><FileText size={17} color="#1557D6" />Notes <Box component="span" sx={{ fontWeight: 400, color: neutral[600] }}>(Optional)</Box></Typography>
            <Typography variant="body2" sx={{ color: lic.notes ? neutral[900] : neutral[500] }}>{lic.notes || 'No notes added.'}</Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box sx={card}>
            <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}><Zap size={19} color="#1557D6" />Activation Workflow <Box component="span" sx={{ fontWeight: 400, color: neutral[600] }}>(Automatic)</Box></Typography>
            <Box sx={{ display: 'grid', gap: 0.75 }}>
              {steps.map(([title, text, done], i) => (
                <Box key={title} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', p: 1, borderRadius: '10px', bgcolor: i === 4 ? '#EEE9FD' : done ? '#E8F6EE' : '#F4F6FA' }}>
                  {i === 4 ? <Rocket size={22} color="#6D4BD8" style={{ flexShrink: 0 }} /> : done ? <CheckCircle2 size={22} color="#15803D" style={{ flexShrink: 0 }} /> : <Circle size={22} color="#98A0B3" style={{ flexShrink: 0 }} />}
                  <Box><Typography sx={{ fontSize: 13, fontWeight: 600, color: i === 4 ? '#5B3DC4' : 'inherit' }}>{title}</Typography><Typography variant="caption" sx={{ color: neutral[600], display: 'block', lineHeight: 1.3 }}>{text}</Typography></Box>
                </Box>
              ))}
            </Box>
          </Box>
          <Box sx={card}>
            <Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}><Send size={19} color="#1557D6" />Next Actions</Typography>
            <Box sx={{ display: 'grid', gap: 1 }}>
              {canManage && <Button variant="contained" startIcon={<Mail size={16} />} onClick={onResend}>Send Key to Company (Email)</Button>}
              <Button variant="outlined" startIcon={<Download size={16} />} onClick={() => onSheet(true)} sx={outlineBtn}>Download Licence Details (PDF)</Button>
              <Button variant="outlined" startIcon={<Printer size={16} />} onClick={() => onSheet(true)} sx={outlineBtn}>Print Licence</Button>
              <Button variant="outlined" startIcon={<Eye size={16} />} onClick={() => router.push(`/licences?status=${encodeURIComponent(lic.status)}&focus=${lic.id}`)} sx={outlineBtn}>View Licence Details</Button>
              <Button variant="outlined" startIcon={<Building2 size={16} />} onClick={() => router.push(`/companies/${lic.company}`)} sx={outlineBtn}>View Company Details</Button>
            </Box>
            <Typography variant="caption" sx={{ display: 'flex', gap: 0.75, color: neutral[500], mt: 1.25 }}><ShieldCheck size={14} style={{ flexShrink: 0, marginTop: 2 }} />The PDF is made with your browser&apos;s print dialog: choose &quot;Save as PDF&quot;.</Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

function Generate() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const preset = useSearchParams().get('company') || '';
  const companies = useApi('/companies');
  const subs = useApi('/subscriptions');
  const licences = useApi('/licences');
  const cfg = useConfig('licence-settings');
  const [v, setV] = useState({ company: preset, key_type: 'Standard', activation_limit: 1, environment: 'Production', deployment_type: 'Cloud / SaaS', key_validity: 'subscription', activation_mode: 'online', bind_domain: false, bind_company: true, offline_grace: true, offline_grace_days: 7, allow_reactivation: true, ip_restriction: false, notes: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [sheet, setSheet] = useState(null);
  const seeded = useRef(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };

  // start from the defaults saved in Licence Settings
  useEffect(() => {
    if (seeded.current || !cfg.value) return;
    seeded.current = true;
    const c = cfg.value;
    setV((s) => ({ ...s, activation_mode: c.activation_mode === 'offline' ? 'offline' : 'online', bind_domain: Boolean(c.bind_domain), activation_limit: c.default_activation_limit ?? 1, bind_company: c.bind_company_id !== false, ip_restriction: Boolean(c.bind_ip), allow_reactivation: c.allow_reactivation !== false, offline_grace: Number(c.offline_grace_days) > 0, offline_grace_days: Number(c.offline_grace_days) > 0 ? Number(c.offline_grace_days) : 7 }));
  }, [cfg.value]);

  const validityTouched = useRef(false);
  const latestSub = (id) => (subs.data || []).filter((s) => String(s.company) === String(id)).sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
  const eligible = useMemo(() => (companies.data || []).filter((c) => !['No subscription', 'Expired'].includes(c.subscription_status) || String(c.id) === String(preset)), [companies.data, preset]);
  const company = (companies.data || []).find((c) => String(c.id) === String(v.company));
  const sub = company ? latestSub(company.id) : null;
  const existing = sub ? (licences.data || []).find((l) => l.subscription === sub.id) : null;
  const subId = sub?.id;
  const annual = sub ? Math.round((new Date(sub.end_date) - new Date(sub.start_date)) / 86400000) >= 360 && Math.round((new Date(sub.end_date) - new Date(sub.start_date)) / 86400000) <= 372 : false;
  // default the key validity to the subscription term: 12 Months (Annual) for an annual plan, otherwise "Same as subscription"
  useEffect(() => { if (!subId || validityTouched.current) return; setV((x) => ({ ...x, key_validity: annual ? 12 : 'subscription' })); }, [subId, annual]);
  const loading = companies.loading || subs.loading || licences.loading;
  const loadError = companies.error || subs.error || licences.error;

  const sheetData = (key) => ({ preview: !key, key, company: company?.name, code: company?.code, plan: sub?.plan_name, start: sub?.start_date, end: sub?.end_date, users: sub?.max_users, projects: sub?.max_projects, storage: sub?.storage_gb, key_type: v.key_type, limit: v.activation_limit, environment: v.environment, deployment: v.deployment_type, bind_company: v.bind_company, grace: v.offline_grace ? Number(v.offline_grace_days) : 0, allow_reactivation: v.allow_reactivation, ip_restriction: v.ip_restriction, notes: v.notes, mode: v.activation_mode, validity: v.key_validity });

  const generate = async () => {
    const er = {};
    if (!v.company) er.company = 'Choose a company';
    else if (!sub) er.company = 'This company has no subscription. Assign one first.';
    if (!(Number(v.activation_limit) >= 1)) er.activation_limit = 'Enter at least 1';
    setErrors(er); if (Object.keys(er).length) return;
    if (existing && !(await confirm({ title: 'Replace the current activation key?', message: `${company.name} already has a key (${existing.status}). A new key is generated and the current one stops working immediately. Anyone using the old key must activate again with the new one.`, confirmLabel: 'Generate new key', danger: true }))) return;
    setBusy(true);
    try {
      const res = await api.post('/licences/generate', { company: Number(v.company), subscription: sub.id, regenerate: Boolean(existing), key_type: v.key_type, activation_limit: Number(v.activation_limit), environment: v.environment, deployment_type: v.deployment_type, bind_company: v.bind_company, offline_grace: v.offline_grace || v.activation_mode === 'offline', offline_grace_days: Number(v.offline_grace_days), activation_mode: v.activation_mode, key_validity: v.key_validity, bind_domain: v.bind_domain, allow_reactivation: v.allow_reactivation, ip_restriction: v.ip_restriction, notes: v.notes });
      setResult(res.licence); licences.reload(); toast.success('Activation key generated');
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const email = async () => { try { const l = await api.post(`/licences/${result.id}/resend`); setResult((r) => ({ ...r, ...l })); licences.reload(); toast.success(`Key emailed to ${company?.email}`); } catch (e) { toast.error(getErrorMessage(e)); } };

  if (loadError) return <Panel><Typography color="error">{loadError}</Typography></Panel>;
  if (result) {
    return (
      <>
        <Delivered lic={result} company={company} onResend={email} onSheet={(auto) => setSheet({ data: sheetData(result.key), autoPrint: auto })} router={router} canManage />
        <LicenceSheet key={sheet ? `${sheet.data.key}-${sheet.autoPrint}` : 'none'} open={Boolean(sheet)} onClose={() => setSheet(null)} data={sheet?.data} autoPrint={sheet?.autoPrint} />
      </>
    );
  }
  const t = planTheme(sub?.plan_name);
  const Info = ({ icon: I, label, children }) => <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}><I size={20} color="#1557D6" style={{ flexShrink: 0 }} /><Box sx={{ minWidth: 0 }}><Typography variant="caption" sx={{ color: neutral[600], display: 'block', lineHeight: 1.2 }}>{label}</Typography><Typography sx={{ fontSize: 12.5, fontWeight: 500, wordBreak: 'break-word' }}>{children || '—'}</Typography></Box></Box>;

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 360px' }, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Panel title={<StepTitle n={1}>Select Company &amp; Subscription</StepTitle>}>
          {loading ? <Skeleton height={120} /> : (
            <>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.5fr 1fr 1fr 1.3fr' }, alignItems: 'end' }}>
                <Field name="company" label="Company" select required value={v.company} onChange={set} errors={errors} helper={eligible.length ? undefined : 'No company has a running subscription. Assign one first.'}>
                  {eligible.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.name} ({c.code})</MenuItem>)}
                </Field>
                <Info icon={BarChart3} label="Industry">{company?.industry}</Info>
                <Info icon={UserRound} label="Contact Person">{company?.contact_name}</Info>
                <Info icon={Mail} label="Email">{company?.email}</Info>
              </Box>
              <Box sx={{ mt: 2, p: 1.5, borderRadius: '12px', bgcolor: '#F1F5FB' }}>
                <Typography sx={{ fontWeight: 600, fontSize: 13.5, mb: 1 }}>Subscription Details <Box component="span" sx={{ fontWeight: 400, color: neutral[600] }}>(Current / To Assign)</Box></Typography>
                {sub ? (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', '& > *:not(:first-of-type)': { pl: 2.5, ml: 2.5, borderLeft: `1px solid ${neutral[200]}` } }}>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', px: 1.5, py: 1, borderRadius: '10px', background: t.band }}><Layers size={22} color={t.fg} /><Typography sx={{ fontWeight: 600 }}>{sub.plan_name} Plan</Typography><StatusChip status={sub.status} /></Box>
                    <Info icon={CalendarDays} label="Validity Period">{fmtDate(sub.start_date)} – {fmtDate(sub.end_date)}</Info>
                    <Info icon={Users} label="Users">{sub.max_users}</Info>
                    <Info icon={FolderKanban} label="Projects">{sub.max_projects}</Info>
                    <Info icon={Database} label="Storage">{sub.storage_gb} GB</Info>
                  </Box>
                ) : <Typography variant="body2" sx={{ color: neutral[500] }}>{company ? 'This company has no subscription yet.' : 'Choose a company to see its subscription.'}</Typography>}
              </Box>
              {existing && <Typography variant="body2" sx={{ mt: 1.5, color: '#B45309' }}>This subscription already has a key ({existing.status}). Generating a new one replaces it; you will be asked to confirm.</Typography>}
            </>
          )}
        </Panel>

        <Panel title={<StepTitle n={2}>Activation Key Configuration</StepTitle>}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.75 }}>Key Type <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
          <Box role="radiogroup" sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, mb: 2 }}>
            {KEY_TYPES.map(([k, label, hint]) => (
              <Box key={k} onClick={() => set('key_type', k)} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pr: 1, borderRadius: '10px', cursor: 'pointer', border: `1px solid ${v.key_type === k ? '#1557D6' : neutral[100]}`, bgcolor: v.key_type === k ? '#EAF1FE' : '#fff' }}>
                <Radio size="small" checked={v.key_type === k} onChange={() => set('key_type', k)} slotProps={{ input: { 'aria-label': label } }} />
                <Box><Typography sx={{ fontSize: 13, fontWeight: 500 }}>{label}</Typography><Typography variant="caption" sx={{ color: neutral[600] }}>{hint}</Typography></Box>
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' }, alignItems: 'start' }}>
            <Field name="key_validity" label="Licence Validity" select value={v.key_validity} onChange={(k, val) => { validityTouched.current = true; set(k, val); }} helper={sub ? (v.key_validity === 'subscription' ? `Until ${fmtDate(sub.end_date)} (subscription end)` : 'Key stops working after this period, or at subscription end if sooner') : undefined}>{VALIDITY.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</Field>
            <Field name="activation_limit" label="Activation Limit" type="number" required value={v.activation_limit} onChange={set} errors={errors} helper="Installations allowed" slotProps={{ htmlInput: { min: 1 } }} />
            <Field name="environment" label="Environment" select value={v.environment} onChange={set}>{ENVIRONMENTS.map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</Field>
            <Field name="deployment_type" label="Deployment Type" select value={v.deployment_type} onChange={set}>{DEPLOYMENTS.map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</Field>
          </Box>
          <Box sx={{ mt: 2, p: 1.5, borderRadius: '12px', bgcolor: '#F1F5FB' }}>
            <Typography sx={{ fontWeight: 600, fontSize: 13.5, mb: 0.5, display: 'flex', gap: 1, alignItems: 'center' }}><Settings size={18} color="#1557D6" />Advanced Options</Typography>
            <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', md: '1.2fr 1.3fr 1.2fr' }, alignItems: 'center' }}>
              <FormControlLabel control={<Checkbox size="small" checked={v.bind_company} onChange={(e) => set('bind_company', e.target.checked)} />} label={<Typography variant="body2">Bind with Company ID{company ? ` (${company.code})` : ''}</Typography>} />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FormControlLabel sx={{ mr: 0 }} control={<Checkbox size="small" checked={v.offline_grace} onChange={(e) => set('offline_grace', e.target.checked)} />} label={<Typography variant="body2">Enable Offline Grace Period</Typography>} />
                <TextField select size="small" value={v.offline_grace_days} disabled={!v.offline_grace} onChange={(e) => set('offline_grace_days', e.target.value)} sx={{ width: 110 }}>{GRACE_DAYS.map((d) => <MenuItem key={d} value={d}>{d} Days</MenuItem>)}</TextField>
              </Box>
              <FormControlLabel control={<Checkbox size="small" checked={v.bind_domain} onChange={(e) => set('bind_domain', e.target.checked)} />} label={<Typography variant="body2">Bind with Domain <Box component="span" sx={{ color: neutral[500] }}>(first domain that activates)</Box></Typography>} />
              <TextField select size="small" label="Activation Mode" value={v.activation_mode} onChange={(e) => set('activation_mode', e.target.value)} sx={{ minWidth: 260 }}>{MODES.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
              <FormControlLabel control={<Checkbox size="small" checked={v.allow_reactivation} onChange={(e) => set('allow_reactivation', e.target.checked)} />} label={<Typography variant="body2">Allow Re-activation <Box component="span" sx={{ color: neutral[500] }}>(after format / server change)</Box></Typography>} />
              <FormControlLabel control={<Checkbox size="small" checked={v.ip_restriction} onChange={(e) => set('ip_restriction', e.target.checked)} />} label={<Typography variant="body2">Set IP Restriction <Box component="span" sx={{ color: neutral[500] }}>(first network that activates)</Box></Typography>} />
            </Box>
          </Box>
          <Box sx={{ mt: 2 }}><Field name="notes" label="Internal Notes (Optional)" multiline rows={2} value={v.notes} onChange={set} errors={errors} /></Box>
          <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'space-between', flexWrap: 'wrap', mt: 2.5 }}>
            <Button variant="outlined" onClick={() => router.push('/licences')} sx={{ color: neutral[900], borderColor: neutral[200] }}>Cancel</Button>
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <Button variant="outlined" startIcon={<Eye size={16} />} disabled={!company} onClick={() => setSheet({ data: sheetData(null) })} sx={{ color: neutral[900], borderColor: neutral[200] }}>Preview Licence</Button>
              <Button variant="contained" startIcon={<KeyRound size={16} />} onClick={generate} disabled={busy || !company}>{busy ? 'Generating…' : 'Generate Activation Key'}</Button>
            </Box>
          </Box>
        </Panel>
      </Box>

      <Box sx={{ display: 'grid', gap: 2, position: { lg: 'sticky' }, top: { lg: 0 } }}>
        <Panel>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
            <KeyRound size={34} color="#98A0B3" />
            <Box><Typography sx={{ fontSize: 15.5, fontWeight: 600 }}>No key generated yet</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Fill in the details and click Generate Activation Key. The key is created by the server and shown here.</Typography></Box>
          </Box>
        </Panel>
        <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><FileText size={19} color="#1557D6" />Key Details</Box>}>
          {[['Company', company?.name], ['Company ID', company?.code], ['Plan', sub ? <PlanChip key="p" name={sub.plan_name} /> : null], ['Validity', sub ? `${fmtDate(sub.start_date)} – ${fmtDate(sub.end_date)}` : null], ['Key Type', v.key_type], ['Activation Limit', `${v.activation_limit || 1} Device${Number(v.activation_limit) === 1 ? '' : 's'}`], ['Environment', v.environment], ['Deployment', v.deployment_type], ['Notes', v.notes || null]].map(([l, x]) => (
            <Box key={l} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.6 }}><Typography variant="body2" sx={{ color: neutral[600] }}>{l}</Typography><Typography component="div" variant="body2" sx={{ fontWeight: 500, textAlign: 'right', minWidth: 0, wordBreak: 'break-word' }}>{x || '—'}</Typography></Box>
          ))}
        </Panel>
      </Box>
      <LicenceSheet key={sheet ? `${sheet.data.key}-${sheet.autoPrint}` : 'none'} open={Boolean(sheet)} onClose={() => setSheet(null)} data={sheet?.data} autoPrint={sheet?.autoPrint} />
    </Box>
  );
}

export default function GeneratePage() {
  return (
    <>
      <PageHeader title="Generate Activation Key" description="Create a unique activation key for a company's subscription and share it with the client." />
      <Suspense fallback={null}><Generate /></Suspense>
    </>
  );
}
