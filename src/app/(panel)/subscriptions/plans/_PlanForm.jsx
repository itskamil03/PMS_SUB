'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Radio, RadioGroup, Switch, TextField, Typography } from '@mui/material';
import { Database, Eye, Info, Layers, LayoutGrid, Pencil, Save, Users, FolderKanban, CheckCircle2, CircleDollarSign } from 'lucide-react';
import { PageHeader, Panel, StatusChip } from '@/components/ui';
import { Field, Grid } from '@/components/Form';
import { planTheme } from '@/components/common';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';

export const ALL_MODULES = ['Project Management', 'Task Management', 'Kanban & Sprint', 'Resource Management', 'Time Tracking', 'Reports & Analytics', 'Document Management', 'Team Collaboration', 'Issue / Bug Tracking', 'Client Management', 'API Integration', 'SSO'];
const MODULE_LABEL = { SSO: 'SSO (Single Sign-On)' };
const BLANK = { name: '', code: '', description: '', price: '', currency: 'INR', billing: 'Annual', max_users: '', max_projects: '', storage_gb: '', modules: [], active: true, popular: false };

const SectionTitle = ({ icon: Icon, children }) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Box sx={{ color: '#1557D6', display: 'grid' }}><Icon size={20} /></Box>{children}</Box>;

/** Full-page create / edit form for a subscription plan, with the live "Plan Preview" panel (mockup 018). */
export default function PlanForm({ plan, readOnly = false }) {
  const router = useRouter();
  const toast = useToast();
  const editing = Boolean(plan?.id);
  const [v, setV] = useState(editing ? { ...BLANK, ...plan, price: String(plan.price) } : { ...BLANK });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const toggle = (m) => set('modules', v.modules.includes(m) ? v.modules.filter((x) => x !== m) : [...v.modules, m]);
  const t = planTheme(v.name);
  const per = v.billing === 'Monthly' ? 'Month' : 'Year';

  const save = async () => {
    const er = {};
    if (!v.name.trim()) er.name = 'Plan name is required';
    if (!v.code.trim()) er.code = 'Plan code is required';
    if (!(Number(v.price) > 0)) er.price = 'Enter the plan price';
    for (const [k, label] of [['max_users', 'Max users'], ['max_projects', 'Max projects'], ['storage_gb', 'Storage limit']]) if (!(Number(v[k]) > 0)) er[k] = `${label} must be above zero`;
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = { ...v, name: v.name.trim(), code: v.code.trim().toUpperCase(), price: Number(v.price), max_users: Number(v.max_users), max_projects: Number(v.max_projects), storage_gb: Number(v.storage_gb) };
      delete body.companies;
      if (editing) await api.patch(`/plans/${plan.id}`, body); else await api.post('/plans', body);
      toast.success(editing ? 'Plan updated' : 'Plan created');
      router.push('/subscriptions/plans');
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); setBusy(false); }
  };

  const title = readOnly ? `${plan.name} Plan` : editing ? `Edit ${plan.name}` : 'Create Subscription Plan';
  const crumb = readOnly ? plan.name : editing ? 'Edit Plan' : 'Create Plan';
  return (
    <>
      <PageHeader title={title} crumb={crumb} icon={readOnly ? Eye : editing ? Pencil : Layers}
        description={readOnly ? 'Plan details (read only).' : 'Define a new subscription plan with pricing, limits and enabled modules.'}
        actions={readOnly && <Button variant="contained" startIcon={<Pencil size={16} />} onClick={() => router.push(`/subscriptions/plans/${plan.id}/edit`)}>Edit Plan</Button>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 360px' }, alignItems: 'start' }}>
        <Box component="fieldset" disabled={readOnly || busy} sx={{ display: 'grid', gap: 2, border: 0, p: 0, m: 0, minWidth: 0 }}>
          <Panel title={<SectionTitle icon={Info}>Plan Basic Information</SectionTitle>}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.6fr 1fr 0.8fr' }, alignItems: 'start' }}>
              <Field name="name" label="Plan Name" required value={v.name} onChange={set} errors={errors} />
              <Field name="code" label="Plan Code" required value={v.code} onChange={(k, x) => set(k, x.toUpperCase())} errors={errors} helper="Short code, e.g. PRO" />
              <Box>
                <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Plan Status</Typography>
                <FormControlLabel control={<Switch checked={v.active} onChange={(e) => set('active', e.target.checked)} />} label={v.active ? 'Active' : 'Inactive'} />
              </Box>
            </Box>
            <Box sx={{ mt: 2 }}><Field name="description" label="Plan Description" multiline rows={2} value={v.description} onChange={set} errors={errors} /></Box>
          </Panel>

          <Panel title={<SectionTitle icon={CircleDollarSign}>Pricing &amp; Duration</SectionTitle>}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr 1fr 1fr' }, alignItems: 'start' }}>
              <Box>
                <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Billing Type <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
                <RadioGroup row value={v.billing} onChange={(e) => set('billing', e.target.value)}>
                  <FormControlLabel value="Annual" control={<Radio size="small" />} label="Annual" />
                  <FormControlLabel value="Monthly" control={<Radio size="small" />} label="Monthly" />
                </RadioGroup>
              </Box>
              <Field name="price" label="Price (₹)" type="number" required value={v.price} onChange={set} errors={errors} helper="Before GST" />
              <Field name="currency" label="Currency" select value={v.currency} onChange={set} errors={errors}><MenuItem value="INR">INR (₹)</MenuItem></Field>
              <Box sx={{ pt: 3 }}><FormControlLabel control={<Checkbox checked={v.popular} onChange={(e) => set('popular', e.target.checked)} />} label="Show as Most Popular" /></Box>
            </Box>
          </Panel>

          <Panel title={<SectionTitle icon={Users}>Plan Limits</SectionTitle>}>
            <Grid cols={3}>
              <Field name="max_users" label="Max Users" type="number" required value={v.max_users} onChange={set} errors={errors} />
              <Field name="max_projects" label="Max Projects" type="number" required value={v.max_projects} onChange={set} errors={errors} />
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 1, alignItems: 'start' }}>
                <Field name="storage_gb" label="Storage Limit" type="number" required value={v.storage_gb} onChange={set} errors={errors} />
                <Box sx={{ pt: 2.9 }}><TextField select size="small" fullWidth value="GB" disabled><MenuItem value="GB">GB</MenuItem></TextField></Box>
              </Box>
            </Grid>
          </Panel>

          <Panel title={<SectionTitle icon={Layers}>Enable Modules / Features</SectionTitle>}>
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: 'repeat(4, 1fr)' } }}>
              {ALL_MODULES.map((m) => (
                <Box key={m} sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '8px', bgcolor: '#F8FAFD', pl: 0.5 }}>
                  <FormControlLabel sx={{ m: 0, width: '100%' }} control={<Checkbox size="small" checked={v.modules.includes(m)} onChange={() => toggle(m)} />} label={<Typography sx={{ fontSize: 12.5 }}>{MODULE_LABEL[m] || m}</Typography>} />
                </Box>
              ))}
            </Box>
          </Panel>

          {!readOnly && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 2, bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px' }}>
              <Button variant="outlined" onClick={() => router.push('/subscriptions/plans')} sx={{ color: neutral[900], borderColor: neutral[200] }}>Cancel</Button>
              <Button variant="contained" startIcon={<Save size={16} />} onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? 'Save Plan' : 'Create Plan'}</Button>
            </Box>
          )}
        </Box>

        <Panel title={<SectionTitle icon={Eye}>Plan Preview</SectionTitle>} sx={{ position: { lg: 'sticky' }, top: { lg: 0 } }}>
          <Box sx={{ p: 1.75, borderRadius: '12px', background: t.band, display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
            <Box sx={{ width: 46, height: 46, borderRadius: '50%', bgcolor: t.soft, color: t.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Layers size={22} /></Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 17.5, fontWeight: 600 }}>{v.name || 'Plan name'}</Typography>
              <Typography variant="body2" sx={{ color: neutral[600] }}>{v.description || 'The description appears here.'}</Typography>
            </Box>
            <StatusChip status={v.active ? 'Active' : 'Inactive'} />
          </Box>
          {v.popular && <Box sx={{ display: 'inline-block', mt: 1.5, px: 1.25, py: 0.25, borderRadius: 999, bgcolor: t.fg, color: '#fff', fontSize: 12, fontWeight: 600 }}>★ Most Popular</Box>}
          <Box sx={{ mt: 1.5, py: 1.25, textAlign: 'center', borderRadius: '10px', background: t.band }}>
            <Typography component="span" sx={{ fontSize: 19, fontWeight: 600 }}>{inr(Number(v.price) || 0)}</Typography><Typography component="span" sx={{ fontSize: 14 }}> / {per}</Typography>
          </Box>
          <Box sx={{ my: 2, display: 'grid', gap: 1.25 }}>
            {[[Users, `Up to ${v.max_users || 0} Users`], [Layers, `Up to ${v.max_projects || 0} Projects`], [Database, `${v.storage_gb || 0} GB Storage`], [LayoutGrid, `Enabled Modules (${v.modules.length})`]].map(([I, x]) => <Box key={x} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', fontSize: 13, fontWeight: 500 }}><I size={18} color="#1557D6" />{x}</Box>)}
          </Box>
          <Box sx={{ borderTop: `1px solid ${neutral[100]}`, pt: 1.5, display: 'grid', gap: 1 }}>
            {v.modules.length === 0 && <Typography variant="body2" sx={{ color: neutral[500] }}>No modules enabled yet.</Typography>}
            {ALL_MODULES.filter((m) => v.modules.includes(m)).map((m) => <Box key={m} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', fontSize: 12.5 }}><CheckCircle2 size={16} color="#15803D" />{MODULE_LABEL[m] || m}</Box>)}
          </Box>
          {editing && <Typography variant="body2" sx={{ color: neutral[500], mt: 2 }}><FolderKanban size={13} style={{ verticalAlign: -2 }} /> Used by {plan.companies ?? 0} {plan.companies === 1 ? 'company' : 'companies'}. Changing limits does not change existing subscriptions.</Typography>}
        </Panel>
      </Box>
    </>
  );
}
