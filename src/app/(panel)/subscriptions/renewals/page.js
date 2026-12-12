'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Box, Button, MenuItem, Radio, Tab, Tabs, TextField, Typography } from '@mui/material';
import { AlertTriangle, Building2, CalendarClock, Clock, Download, History, Layers, Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { InfoRow, PlanChip } from '@/components/common';
import { Field } from '@/components/Form';
import { Tag } from '@/components/ui/kit';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, fmtDateTime, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { CompanyCell, FilterBar, NumberedTable } from '@/app/(panel)/licences/_parts';
import { daysUntil, downloadCsv, ofLimit } from '@/app/(panel)/licences/_lib';

const MONTHS = [[1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '12 months (annual)'], [24, '24 months'], [36, '36 months']];
const DUE_OPTIONS = [['all', 'All Dates'], ['expired', 'Already expired'], ['7', 'Within 7 days'], ['30', 'Within 30 days']];
const STATUS_OPTIONS = [['all', 'All Status'], ['Due for Renewal', 'Due for Renewal'], ['Expired', 'Expired'], ['Active', 'Active'], ['Suspended', 'Suspended']];
const ratio = (u, l) => (l > 0 ? u / l : 0);

function Renewals() {
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const preset = useSearchParams().get('company') || '';
  const licences = useApi('/licences');
  const plans = useApi('/plans');
  const events = useApi('/licence-events');
  const cfg = useApi('/config/licence-settings');
  const [tab, setTab] = useState('renewal');
  const [q, setQ] = useState(''); const [planF, setPlanF] = useState('all'); const [statusF, setStatusF] = useState('all'); const [dueF, setDueF] = useState('all');
  const [sel, setSel] = useState(preset ? Number(preset) : null);
  const [option, setOption] = useState('renew');
  const [targetPlan, setTargetPlan] = useState('');
  const [months, setMonths] = useState(12);
  const [busy, setBusy] = useState(false);
  const edit = can('subscriptions', 'edit');
  const window_ = Number(cfg.data?.expiry_reminder_days) || 30;
  const allowChange = cfg.data?.allow_plan_change !== false;

  const planList = useMemo(() => [...(plans.data || [])].filter((p) => p.active).sort((a, b) => a.price - b.price), [plans.data]);
  const rows = useMemo(() => {
    const latest = new Map();
    for (const l of licences.data || []) { const c = latest.get(l.company); if (!c || String(l.end_date) > String(c.end_date)) latest.set(l.company, l); }
    return [...latest.values()].map((l) => {
      const days = daysUntil(l.end_date);
      const status = l.status === 'Suspended' ? 'Suspended' : days < 0 ? 'Expired' : days <= window_ ? 'Due for Renewal' : 'Active';
      const cur = planList.find((p) => p.name === l.plan_name);
      const r = Math.max(ratio(l.users, l.max_users), ratio(l.projects, l.max_projects), ratio(l.storage_used_gb, l.storage_gb));
      const higher = cur ? planList.filter((p) => p.price > cur.price) : [];
      const fits = (p) => l.users <= p.max_users && l.projects <= p.max_projects && l.storage_used_gb <= p.storage_gb;
      const lower = cur ? planList.filter((p) => p.price < cur.price && fits(p)) : [];
      return { ...l, id: l.company, licence_id: l.id, days, renewal: status, usage_pct: Math.round(r * 100), higher, lower, upgrade: r >= 0.8 && higher.length > 0, downgrade: r < 0.4 && lower.length > 0 };
    }).sort((a, b) => a.days - b.days);
  }, [licences.data, planList, window_]);

  const kpi = { due: rows.filter((r) => r.renewal === 'Due for Renewal' || r.renewal === 'Expired').length, d7: rows.filter((r) => r.days >= 0 && r.days <= 7).length, d30: rows.filter((r) => r.days >= 0 && r.days <= 30).length, up: rows.filter((r) => r.upgrade).length, down: rows.filter((r) => r.downgrade).length };
  const history = useMemo(() => (events.data || []).filter((e) => ['Renewed', 'Plan changed'].includes(e.type)).sort((a, b) => String(b.at).localeCompare(String(a.at))), [events.data]);

  const base = tab === 'upgrade' ? rows.filter((r) => r.upgrade) : tab === 'downgrade' ? rows.filter((r) => r.downgrade) : rows;
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return base.filter((r) => (!n || [r.company_name, r.company_code, r.key].some((x) => String(x || '').toLowerCase().includes(n))) && (planF === 'all' || r.plan_name === planF) && (statusF === 'all' || r.renewal === statusF)
      && (dueF === 'all' || (dueF === 'expired' ? r.days < 0 : r.days >= 0 && r.days <= Number(dueF))));
  }, [base, q, planF, statusF, dueF]);
  const filtered = Boolean(q.trim()) || planF !== 'all' || statusF !== 'all' || dueF !== 'all';
  const reset = () => { setQ(''); setPlanF('all'); setStatusF('all'); setDueF('all'); };
  const selected = rows.find((r) => r.id === sel) || shown[0] || null;

  const choose = (r, opt = 'renew') => { setSel(r.id); setOption(opt); setTargetPlan(''); };
  useEffect(() => { setTargetPlan(''); }, [option, sel]);
  const options = option === 'upgrade' ? selected?.higher || [] : option === 'downgrade' ? selected?.lower || [] : [];
  const chosenPlan = options.find((p) => String(p.id) === String(targetPlan)) || options[0];
  const price = option === 'renew' ? planList.find((p) => p.name === selected?.plan_name) : chosenPlan;

  const proceed = async () => {
    if (!selected) return;
    const verb = option === 'renew' ? 'Renew' : option === 'upgrade' ? 'Upgrade' : 'Downgrade';
    if (option !== 'renew' && !chosenPlan) { toast.error(`No plan is available to ${option} to.`); return; }
    if (!(await confirm({ title: `${verb} ${selected.company_name}?`, message: `${option === 'renew' ? `Extends the ${selected.plan_name} plan` : `Moves ${selected.plan_name} to ${chosenPlan.name} and updates limits`} by ${months} month(s) and creates an invoice${price ? ` for ${inr(price.price)} + GST` : ''}.`, confirmLabel: verb }))) return;
    setBusy(true);
    try {
      const res = await api.post(`/subscriptions/${selected.subscription}/renew`, { months: Number(months), ...(option !== 'renew' ? { plan: chosenPlan.id } : {}) });
      toast.success(`Done. New end date ${fmtDate(res.subscription.end_date)}; invoice ${res.invoice.number} created.`);
      licences.reload(); events.reload();
    } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };

  const expiryCell = (r) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, whiteSpace: 'nowrap' }}><span>{fmtDate(r.end_date)}</span>{r.renewal !== 'Active' && <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 11.5, color: r.days < 0 ? '#DC2626' : '#C2610C', fontWeight: 500 }}><Clock size={13} />{r.days < 0 ? `Expired ${-r.days} day${r.days === -1 ? '' : 's'} ago` : `Expiring in ${r.days} day${r.days === 1 ? '' : 's'}`}</Box>}</Box>;
  const statusCell = (r) => <Tag tone={r.renewal === 'Active' ? 'green' : r.renewal === 'Suspended' ? 'grey' : r.renewal === 'Expired' ? 'red' : 'amber'}>{r.renewal}</Tag>;
  const actionCell = (r) => edit && (
    <Box sx={{ display: 'flex', gap: 0.75, whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
      {r.higher.length > 0 && r.renewal === 'Active' && <Button size="small" variant="outlined" startIcon={<TrendingUp size={14} />} onClick={() => choose(r, 'upgrade')}>Upgrade</Button>}
      <Button size="small" variant="contained" onClick={() => choose(r, 'renew')}>Renew</Button>
    </Box>
  );
  const head = [{ key: 'company_name', header: 'Company Name', render: (r) => <CompanyCell name={r.company_name} /> }, { key: 'company_code', header: 'Company ID' }, { key: 'plan_name', header: 'Current Plan', render: (r) => <PlanChip name={r.plan_name} /> }];
  const usageCols = [
    { key: 'users', header: 'Users', sub: 'Used / Limit', render: (r) => ofLimit(r.users, r.max_users) }, { key: 'projects', header: 'Projects', sub: 'Used / Limit', render: (r) => ofLimit(r.projects, r.max_projects) },
    { key: 'storage', header: 'Storage', sub: 'Used / Limit', render: (r) => `${r.storage_used_gb} GB / ${r.storage_gb} GB` }, { key: 'usage_pct', header: 'Highest Use', render: (r) => `${r.usage_pct}%` },
  ];
  const columns = tab === 'upgrade'
    ? [...head, ...usageCols, { key: 'sug', header: 'Suggested Plan', render: (r) => <PlanChip name={r.higher[0]?.name} /> }, { key: 'a', header: 'Action', render: (r) => edit && <Button size="small" variant="contained" onClick={(e) => { e.stopPropagation(); choose(r, 'upgrade'); }}>Upgrade</Button> }]
    : tab === 'downgrade'
      ? [...head, ...usageCols, { key: 'sug', header: 'Fits Plan', render: (r) => <PlanChip name={r.lower[r.lower.length - 1]?.name} /> }, { key: 'a', header: 'Action', render: (r) => edit && <Button size="small" variant="outlined" onClick={(e) => { e.stopPropagation(); choose(r, 'downgrade'); }}>Downgrade</Button> }]
      : [...head, { key: 'end_date', header: 'Current Expiry', render: expiryCell }, { key: 'renewal', header: 'Renewal Status', render: statusCell }, { key: 'a', header: 'Action', render: actionCell }];

  const exportCsv = () => {
    if (tab === 'history') downloadCsv('renewal-history.csv', ['When', 'Company', 'Event', 'Details', 'By'], history.map((e) => [e.at, e.company_name, e.type, e.note, e.by]));
    else downloadCsv('renewals.csv', ['Company', 'Company ID', 'Plan', 'Expiry', 'Days left', 'Renewal status', 'Users', 'Projects', 'Storage GB'], shown.map((r) => [r.company_name, r.company_code, r.plan_name, r.end_date, r.days, r.renewal, `${r.users}/${r.max_users}`, `${r.projects}/${r.max_projects}`, `${r.storage_used_gb}/${r.storage_gb}`]));
  };
  const loading = licences.loading || plans.loading;
  const err = licences.error || plans.error;

  return (
    <>
      <PageHeader title="Renewals & Upgrades" description="Manage subscription renewals, plan upgrades and downgrades for your companies." icon={RefreshCw} crumb="Renewals & Upgrades"
        actions={<><Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>{can('subscriptions', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/subscriptions/assign')}>Assign New Subscription</Button>}</>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Due for Renewal" value={kpi.due} icon={CalendarClock} tone="blue" loading={loading} />
        <StatCard label="Expiring in 7 Days" value={kpi.d7} icon={AlertTriangle} tone="amber" loading={loading} />
        <StatCard label="Expiring in 30 Days" value={kpi.d30} icon={CalendarClock} tone="purple" loading={loading} />
        <StatCard label="Upgrade Suggestions" value={kpi.up} icon={TrendingUp} tone="green" loading={loading} />
        <StatCard label="Downgrade Suggestions" value={kpi.down} icon={TrendingDown} tone="purple" loading={loading} />
      </Box>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 2, borderBottom: `1px solid ${neutral[100]}` }}>
        <Tab value="renewal" icon={<CalendarClock size={17} />} iconPosition="start" label="Renewal List" />
        <Tab value="upgrade" icon={<TrendingUp size={17} />} iconPosition="start" label={`Upgrade Suggestions (${kpi.up})`} />
        <Tab value="downgrade" icon={<TrendingDown size={17} />} iconPosition="start" label={`Downgrade Suggestions (${kpi.down})`} />
        <Tab value="history" icon={<History size={17} />} iconPosition="start" label="Renewal History" />
      </Tabs>
      {tab === 'upgrade' && <Alert severity="info" sx={{ mb: 2 }}>Companies using 80% or more of a plan limit, based on their real usage. A higher plan is available for each.</Alert>}
      {tab === 'downgrade' && <Alert severity="info" sx={{ mb: 2 }}>Companies using under 40% of every plan limit, where a cheaper plan still fits their current usage.</Alert>}
      {tab === 'history' ? (
        <NumberedTable rows={history} loading={events.loading} error={events.error} onRetry={events.reload} noun="renewal events" emptyTitle="No renewals yet" emptyDescription="Renewals and plan changes are listed here."
          columns={[{ key: 'at', header: 'When', render: (e) => fmtDateTime(e.at) }, { key: 'company_name', header: 'Company', render: (e) => <CompanyCell name={e.company_name} /> }, { key: 'type', header: 'Event', render: (e) => <StatusChip status={e.type} /> }, { key: 'note', header: 'Details' }, { key: 'by', header: 'By' }]} />
      ) : (
        <>
          <FilterBar search={q} onSearch={setQ} placeholder="Search by company name, company ID or licence key…" onReset={reset}
            filters={[{ label: 'Plan', value: planF, onChange: setPlanF, options: [['all', 'All Plans'], ...planList.map((p) => [p.name, p.name])] }, ...(tab === 'renewal' ? [{ label: 'Status', value: statusF, onChange: setStatusF, options: STATUS_OPTIONS }, { label: 'Due', value: dueF, onChange: setDueF, options: DUE_OPTIONS }] : [])]} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: '1fr 340px' }, alignItems: 'start' }}>
            <Box sx={{ minWidth: 0 }}>
              <NumberedTable columns={columns} rows={shown} loading={loading} error={err} onRetry={() => { licences.reload(); plans.reload(); }} onRowClick={(r) => choose(r, option)} selectedId={selected?.id} filtered={filtered} noun="companies" emptyTitle={tab === 'renewal' ? 'No subscriptions yet' : 'No suggestions right now'} emptyDescription="Companies appear here once they have a subscription." />
            </Box>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Building2 size={19} color="#1557D6" />Company Details</Box>}>
              {!selected ? <Typography variant="body2" sx={{ color: neutral[500] }}>Select a company, or press Renew / Upgrade, to see details and options.</Typography> : (
                <>
                  <InfoRow label="Company Name">{selected.company_name}</InfoRow>
                  <InfoRow label="Company ID">{selected.company_code}</InfoRow>
                  <InfoRow label="Current Plan"><PlanChip name={selected.plan_name} /></InfoRow>
                  <InfoRow label="Current Expiry">{fmtDate(selected.end_date)}</InfoRow>
                  <InfoRow label="Days Remaining">{selected.days < 0 ? <Tag tone="red">Expired {-selected.days} days ago</Tag> : <Tag tone={selected.days <= window_ ? 'red' : 'green'}>{selected.days} Days</Tag>}</InfoRow>
                  <InfoRow label="Users / Limit">{ofLimit(selected.users, selected.max_users)}</InfoRow>
                  <InfoRow label="Projects / Limit">{ofLimit(selected.projects, selected.max_projects)}</InfoRow>
                  <InfoRow label="Storage / Limit">{`${selected.storage_used_gb} GB / ${selected.storage_gb} GB`}</InfoRow>
                  {edit && (
                    <>
                      <Typography sx={{ fontWeight: 600, fontSize: 14.5, mt: 2, mb: 0.5, display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={18} color="#1557D6" />Renewal / Upgrade Options</Typography>
                      {[['renew', 'Renew Current Plan', 'Extend the same plan for the next term.', true], ['upgrade', 'Upgrade Plan', allowChange ? 'Move to a higher plan with more limits.' : 'Plan changes are off in Licence Settings.', allowChange && selected.higher.length > 0], ['downgrade', 'Downgrade Plan', allowChange ? 'Move to a lower plan that still fits current usage.' : 'Plan changes are off in Licence Settings.', allowChange && selected.lower.length > 0]].map(([k, t, d, ok]) => (
                        <Box key={k} onClick={() => ok && setOption(k)} sx={{ display: 'flex', gap: 0.5, alignItems: 'flex-start', p: 0.75, borderRadius: '10px', cursor: ok ? 'pointer' : 'not-allowed', opacity: ok ? 1 : 0.5, bgcolor: option === k ? '#EAF1FE' : 'transparent' }}>
                          <Radio size="small" checked={option === k} disabled={!ok} onChange={() => setOption(k)} slotProps={{ input: { 'aria-label': t } }} />
                          <Box><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{t}</Typography><Typography variant="caption" sx={{ color: neutral[600] }}>{d}</Typography></Box>
                        </Box>
                      ))}
                      <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5 }}>
                        {option !== 'renew' && <Field name="plan" label="New plan" select value={String(chosenPlan?.id ?? '')} onChange={(_, v) => setTargetPlan(v)}>{options.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name} ({inr(p.price)} / {p.billing === 'Monthly' ? 'month' : 'year'})</MenuItem>)}</Field>}
                        <Field name="months" label="Extend by" select value={months} onChange={(_, v) => setMonths(v)} helper={selected.days > 0 ? 'The new period starts after the current end date.' : 'The new period starts today.'}>{MONTHS.map(([m, l]) => <MenuItem key={m} value={m}>{l}</MenuItem>)}</Field>
                      </Box>
                      <Button fullWidth variant="contained" size="large" sx={{ mt: 2 }} onClick={proceed} disabled={busy}>{busy ? 'Working…' : 'Proceed'}</Button>
                    </>
                  )}
                </>
              )}
            </Panel>
          </Box>
        </>
      )}
    </>
  );
}
export default function RenewalsPage() { return <Suspense fallback={null}><Renewals /></Suspense>; }
