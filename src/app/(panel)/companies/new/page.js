'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, MenuItem, Typography } from '@mui/material';
import { Building2, Crown, Award, Users, FolderKanban, Database, LayoutGrid, CheckCircle2 } from 'lucide-react';
import { PageHeader, Panel } from '@/components/ui';
import CompanyForm from '@/components/CompanyForm';
import { Field } from '@/components/Form';
import { planTheme } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { api } from '@/api/client';
import { useToast } from '@/components/ui/feedback';
import { addMonths, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const PERIODS = [[1, 'Monthly (1 Month)'], [3, 'Quarterly (3 Months)'], [6, 'Half-yearly (6 Months)'], [12, 'Annual (12 Months)'], [24, '24 Months'], [36, '36 Months']];

export default function NewCompanyPage() {
  const router = useRouter();
  const toast = useToast();
  const plans = useApi('/plans');
  const [s, setS] = useState({ plan: '', months: 12, start: localDate() });
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const plan = (plans.data || []).find((p) => String(p.id) === String(s.plan));
  const t = planTheme(plan?.name);
  const maxModules = Math.max(0, ...(plans.data || []).map((p) => p.modules.length));

  const aside = (
    <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Crown size={20} color="#1557D6" />Subscription Setup</Box>} description="Configure plan, validity and usage limits for this company." sx={{ position: { lg: 'sticky' }, top: { lg: 0 } }}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Field name="plan" label="Subscription Plan" select value={s.plan} onChange={set} helper="You can also choose the plan on the next step">
          {(plans.data || []).filter((p) => p.active).map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name}</MenuItem>)}
        </Field>
        {plan && <Box sx={{ p: 1.5, borderRadius: '10px', background: t.band, display: 'flex', gap: 1.25, alignItems: 'flex-start' }}><Award size={30} color={t.fg} style={{ flexShrink: 0 }} /><Box><Typography sx={{ fontWeight: 600, color: t.fg }}>{plan.name} Plan</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>{plan.description || 'No description added for this plan.'}</Typography></Box></Box>}
        <Field name="months" label="Subscription Period" select value={s.months} onChange={set}>{PERIODS.map(([m, l]) => <MenuItem key={m} value={m}>{l}</MenuItem>)}</Field>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
          <Field name="start" label="Start Date" type="date" value={s.start} onChange={set} />
          <Field name="end" label="End Date" type="date" value={s.start ? addMonths(s.start, Number(s.months)) : ''} onChange={() => {}} disabled />
        </Box>
        {plan && (
          <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#F1F5FB' }}>
            <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.5 }}>Plan Limits</Typography>
            {[[Users, 'Max Users', plan.max_users], [FolderKanban, 'Max Projects', plan.max_projects], [Database, 'Storage Limit', `${plan.storage_gb} GB`], [LayoutGrid, 'Enabled Modules', plan.modules.length >= maxModules ? 'All Modules' : `${plan.modules.length} modules`]].map(([I, l, x]) => <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5, fontSize: 12.5 }}><I size={16} color={neutral[600]} />{l}<Box sx={{ ml: 'auto', fontWeight: 500 }}>{x}</Box></Box>)}
          </Box>
        )}
        <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#E8F6EE', display: 'flex', gap: 1, fontSize: 12.5, color: neutral[700] }}><CheckCircle2 size={18} color="#15803D" style={{ flexShrink: 0 }} />Activation Key will be generated after saving the company and subscription details.</Box>
      </Box>
    </Panel>
  );

  return (
    <>
      <PageHeader title="Add New Company" description="Register a new client company and configure its subscription and licence details." icon={Building2} crumb="Add Company" />
      <CompanyForm submitLabel="Save & Continue" aside={aside} onCancel={() => router.push('/companies')}
        onSubmit={async (v) => {
          const c = await api.post('/companies', v);
          toast.success(`${c.name} registered`);
          const q = new URLSearchParams({ company: c.id, months: s.months, start: s.start }); if (s.plan) q.set('plan', s.plan);
          router.push(`/subscriptions/assign?${q}`);
        }} />
    </>
  );
}
