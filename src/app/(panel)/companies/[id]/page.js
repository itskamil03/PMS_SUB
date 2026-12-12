'use client';
import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Box, Button, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { ArrowLeft, Building2, CalendarDays, CheckCircle2, Gauge, History, Home, KeyRound, Layers, MapPin, Pencil, ReceiptText, RefreshCw, ShieldCheck, UserRound, Users, Link2, LayoutGrid } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Panel, StatusChip } from '@/components/ui';
import DataTable from '@/components/DataTable';
import { CopyKey, InfoRow, PlanChip, UsageBar } from '@/components/common';
import { TabPills } from '@/components/ui/kit';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, fmtDateTime, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const TABS = [{ key: 0, label: 'Overview', icon: Home }, { key: 1, label: 'Subscription & Licence', icon: Layers }, { key: 2, label: 'Usage & Limits', icon: Gauge }, { key: 3, label: 'Billing & Invoices', icon: ReceiptText }, { key: 4, label: 'Activity Logs', icon: History }];
/** Label : value row with the colons aligned in one column. */
const CRow = ({ label, children }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: '140px 14px 1fr', py: 0.6, fontSize: 13, alignItems: 'baseline' }}>
    <Box sx={{ color: neutral[700] }}>{label}</Box><Box sx={{ color: neutral[500] }}>:</Box><Box sx={{ fontWeight: 500, minWidth: 0, wordBreak: 'break-word' }}>{children || '—'}</Box>
  </Box>
);

export default function CompanyDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { can } = useAuth();
  const [tab, setTab] = useState(0); // 0..4, see TABS
  const company = useApi(`/companies/${id}`);
  const subs = useApi('/subscriptions', { company: id });
  const licences = useApi('/licences', { company: id });
  const invoices = useApi('/invoices', { company: id });
  const payments = useApi('/payments', { company: id });
  const events = useApi('/licence-events', { company: id });
  const usage = useApi('/usage', { company: id });
  const plans = useApi('/plans');

  const c = company.data;
  const sub = useMemo(() => [...(subs.data || [])].sort((a, b) => b.end_date.localeCompare(a.end_date))[0], [subs.data]);
  const lic = (licences.data || [])[0];
  const u = (usage.data || [])[0];
  const planRow = (plans.data || []).find((p) => sub && p.id === sub.plan);
  const maxModules = Math.max(0, ...(plans.data || []).map((p) => p.modules.length));
  const evs = useMemo(() => (events.data || []).filter((e) => String(e.company) === String(id)), [events.data, id]);

  if (company.error) return <ErrorState message={company.error} onRetry={company.reload} />;
  if (company.loading || !c) return <Skeleton height={320} />;

  const tile = (bg, Icon, fg, label, value) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1.5, borderRadius: '10px', bgcolor: bg, minWidth: 0 }}>
      <Icon size={22} color={fg} style={{ flexShrink: 0 }} /><Box sx={{ minWidth: 0 }}><Typography variant="caption" sx={{ color: neutral[700] }}>{label}</Typography><Box sx={{ fontWeight: 500, fontSize: 12.5 }}>{value}</Box></Box>
    </Box>
  );
  const head = (Icon, text) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Icon size={19} color="#1557D6" />{text}</Box>;
  const limits = !sub ? <EmptyState icon={KeyRound} title="No subscription yet" description="Assign a plan to generate the activation key." /> : (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <UsageBar label="Users" used={u?.users || 0} limit={sub.max_users} />
      <UsageBar label="Projects" used={u?.projects || 0} limit={sub.max_projects} />
      <UsageBar label="Storage" used={u?.storage_gb || 0} limit={sub.storage_gb} unit=" GB" />
      {planRow && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontSize: 13 }}><LayoutGrid size={18} color={neutral[600]} /><Box sx={{ width: 70 }}>Modules</Box><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.5, borderRadius: '8px', bgcolor: '#F1F5FB', fontWeight: 500 }}><CheckCircle2 size={15} color="#15803D" />{planRow.modules.length >= maxModules ? 'All Modules Enabled' : `${planRow.modules.length} of ${maxModules} Modules Enabled`}</Box></Box>}
    </Box>
  );

  return (
    <Box>
      <PageHeader title="Company Details" description="View complete company information, subscription, licence and usage details." icon={Building2} crumb="Company Details"
        actions={<>
          <Button variant="outlined" startIcon={<ArrowLeft size={16} />} onClick={() => router.push('/companies')} sx={{ bgcolor: '#fff', color: neutral[900] }}>Back to Companies</Button>
          {can('companies', 'edit') && <Button variant="outlined" startIcon={<Pencil size={16} />} onClick={() => router.push(`/companies/${id}/edit`)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Edit Company</Button>}
          {can('subscriptions', 'add') && !sub && <Button variant="contained" startIcon={<KeyRound size={16} />} onClick={() => router.push(`/subscriptions/assign?company=${id}`)}>Assign Subscription</Button>}
          {can('subscriptions', 'edit') && sub && <Button variant="contained" startIcon={<RefreshCw size={16} />} onClick={() => router.push(`/subscriptions/renewals?company=${id}`)}>Renew / Upgrade</Button>}
        </>} />

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 2, md: 4 }, alignItems: 'center', p: 2.5, mb: 2, bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', boxShadow: '0 2px 8px rgba(15,40,100,0.05)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: '1 1 300px' }}>
          <Box sx={{ width: 60, height: 60, borderRadius: '14px', bgcolor: '#EAF1FE', color: '#1557D6', display: 'grid', placeItems: 'center' }}><Building2 size={30} /></Box>
          <Box><Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}><Typography sx={{ fontSize: 18, fontWeight: 600 }}>{c.name}</Typography><StatusChip status={c.subscription_status} /></Box>
            <Typography variant="body2" sx={{ color: neutral[600] }}>{[c.code, c.industry, [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join('  |  ')}</Typography></Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pl: { md: 4 }, borderLeft: { md: `1px solid ${neutral[100]}` } }}><ShieldCheck size={26} color="#6D3FD6" /><Box><Typography sx={{ fontWeight: 600 }}>{c.plan_name ? `${c.plan_name} Plan` : 'No plan'}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>{planRow?.billing === 'Monthly' ? 'Monthly' : 'Annual'} Subscription</Typography></Box></Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pl: { md: 4 }, borderLeft: { md: `1px solid ${neutral[100]}` } }}><CalendarDays size={26} color="#1557D6" /><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{sub ? <>{fmtDate(sub.start_date)} –<br />{fmtDate(sub.end_date)}</> : '—'}</Typography></Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pl: { md: 4 }, borderLeft: { md: `1px solid ${neutral[100]}` } }}><Users size={26} color="#1557D6" /><Box><Typography sx={{ fontWeight: 600 }}>{u?.users ?? 0} / {sub?.max_users ?? '—'}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Active Users</Typography></Box></Box>
      </Box>

      <TabPills tabs={TABS} value={tab} onChange={setTab} />

      {tab === 0 && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1.6fr' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Panel title={head(Building2, 'Company Information')}>
              <CRow label="Company Name">{c.name}</CRow><CRow label="Company ID">{c.code}</CRow><CRow label="Registration Type">{c.registration_type}</CRow>
              <CRow label="GSTIN / PAN">{[c.gstin, c.pan].filter(Boolean).join(' / ')}</CRow><CRow label="CIN">{c.cin}</CRow><CRow label="Industry / Sector">{c.industry}</CRow>
              <CRow label="Website">{c.website ? <Box component="a" href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer" sx={{ color: '#1557D6', textDecoration: 'none' }}>{c.website}</Box> : ''}</CRow>
            </Panel>
            <Panel title={head(UserRound, 'Contact Information')}>
              <CRow label="Contact Person">{c.contact_name}</CRow><CRow label="Designation">{c.designation}</CRow>
              <CRow label="Mobile Number">{c.phone}</CRow><CRow label="Email Address">{c.email}</CRow><CRow label="Alternate Email">{c.alternate_email}</CRow>
            </Panel>
            <Panel title={head(MapPin, 'Registered Address')}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                <Typography sx={{ fontSize: 13 }}>{[c.address, c.city && `${c.city}${c.pin ? ` – ${c.pin}` : ''}`, c.state, c.country].filter(Boolean).join(', ') || '—'}</Typography>
                <Box sx={{ width: 48, height: 48, borderRadius: '10px', bgcolor: '#E3EEFE', color: '#1557D6', display: 'grid', placeItems: 'center', flexShrink: 0 }}><MapPin size={24} /></Box>
              </Box>
            </Panel>
          </Box>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Panel title={head(ShieldCheck, 'Subscription & Licence Overview')}>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', xl: '1fr 1.2fr 1.5fr 1fr' } }}>
                {tile('#E3EEFE', Layers, '#1557D6', 'Plan', c.plan_name || '—')}
                {tile('#E3F7EA', CalendarDays, '#15803D', 'Validity', sub ? `${fmtDate(sub.start_date)} – ${fmtDate(sub.end_date)}` : '—')}
                {tile('#EDE4FC', Link2, '#6D3FD6', 'Activation Key', <Box sx={{ whiteSpace: 'nowrap' }}><CopyKey value={lic?.key} /></Box>)}
                {tile('#E0F5F5', CheckCircle2, '#0E7C86', 'Licence Status', lic ? <StatusChip status={lic.status} /> : '—')}
              </Box>
            </Panel>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <Panel title={head(Gauge, 'Plan Limits & Usage')}>{limits}</Panel>
              <Panel title={head(CheckCircle2, 'Enabled Modules')}>
                {planRow ? <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.75 }}>{planRow.modules.map((m) => <Box key={m} sx={{ display: 'flex', gap: 0.75, alignItems: 'center', fontSize: 12.5 }}><CheckCircle2 size={15} color="#15803D" style={{ flexShrink: 0 }} />{m}</Box>)}</Box> : <Typography variant="body2" sx={{ color: neutral[500] }}>Assign a plan to enable modules.</Typography>}
              </Panel>
            </Box>
            <Panel title={head(History, 'Recent Activity')} actions={<Button size="small" onClick={() => setTab(4)}>View All →</Button>}>
              {evs.length === 0 ? <Typography variant="body2" sx={{ color: neutral[500] }}>No activity yet.</Typography> : (
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: 520 }}>
                    <TableHead><TableRow><TableCell sx={{ width: 40 }}>#</TableCell><TableCell>Activity</TableCell><TableCell>Performed By</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>Date &amp; Time</TableCell></TableRow></TableHead>
                    <TableBody>{evs.slice(0, 5).map((e, i) => <TableRow key={e.id ?? i}><TableCell>{i + 1}</TableCell><TableCell>{e.type}{e.note ? ` – ${e.note}` : ''}</TableCell><TableCell>{e.by}</TableCell><TableCell sx={{ whiteSpace: 'nowrap', color: neutral[600] }}>{fmtDateTime(e.at)}</TableCell></TableRow>)}</TableBody>
                  </Table>
                </Box>
              )}
            </Panel>
          </Box>
        </Box>
      )}

      {tab === 1 && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          <Panel title={head(Layers, 'Subscription')}>
            {!sub ? <EmptyState icon={KeyRound} title="No subscription yet" description="Assign a plan to generate the activation key." /> : <>
              <InfoRow label="Plan"><PlanChip name={c.plan_name} /></InfoRow><InfoRow label="Status"><StatusChip status={sub.status} /></InfoRow>
              <InfoRow label="Valid">{fmtDate(sub.start_date)} – {fmtDate(sub.end_date)}</InfoRow><InfoRow label="Days left">{sub.days_left}</InfoRow>
              <InfoRow label="Limits">{sub.max_users} users · {sub.max_projects} projects · {sub.storage_gb} GB</InfoRow>
            </>}
          </Panel>
          <Panel title={head(KeyRound, 'Licence')}>
            {!lic ? <EmptyState title="No licence yet" /> : <>
              <InfoRow label="Activation key"><CopyKey value={lic.key} /></InfoRow>
              <InfoRow label="Client software"><StatusChip status={lic.status} /></InfoRow>
              <InfoRow label="Activated on">{fmtDate(lic.activated_at)}</InfoRow>
              <InfoRow label="Activations">{lic.activations} of {lic.activation_limit} allowed</InfoRow>
              <InfoRow label="Key emailed">{fmtDate(lic.emailed_at)}</InfoRow>
              {can('licences', 'view') && <Button size="small" sx={{ mt: 1 }} onClick={() => router.push('/licences')}>Manage licence</Button>}
            </>}
          </Panel>
        </Box>
      )}

      {tab === 2 && <Panel title={head(Gauge, 'Plan Limits & Usage')} description={sub ? `${c.plan_name} plan` : undefined}><Box sx={{ maxWidth: 560 }}>{limits}</Box></Panel>}

      {tab === 3 && (
        <Box sx={{ display: 'grid', gap: 3 }}>
          <Box><Typography variant="h4" sx={{ mb: 1.5 }}>Invoices</Typography>
            <DataTable rows={invoices.data} loading={invoices.loading} error={invoices.error} onRetry={invoices.reload} emptyTitle="No invoices yet"
              columns={[{ key: 'number', header: 'Invoice' }, { key: 'issue_date', header: 'Issued', render: (r) => fmtDate(r.issue_date) }, { key: 'due_date', header: 'Due', render: (r) => fmtDate(r.due_date) }, { key: 'total', header: 'Amount', align: 'right', render: (r) => inr(r.total) }, { key: 'balance', header: 'Balance', align: 'right', render: (r) => inr(r.balance) }, { key: 'status', header: 'Status', render: (r) => <StatusChip status={r.status} /> }]} /></Box>
          <Box><Typography variant="h4" sx={{ mb: 1.5 }}>Payments</Typography>
            <DataTable rows={payments.data} loading={payments.loading} error={payments.error} onRetry={payments.reload} emptyTitle="No payments recorded"
              columns={[{ key: 'number', header: 'Payment' }, { key: 'invoice_number', header: 'Invoice' }, { key: 'date', header: 'Date', render: (r) => fmtDate(r.date) }, { key: 'mode', header: 'Mode' }, { key: 'amount', header: 'Amount', align: 'right', render: (r) => inr(r.amount) }, { key: 'status', header: 'Status', render: (r) => <StatusChip status={r.status} /> }]} /></Box>
        </Box>
      )}

      {tab === 4 && (
        <DataTable rows={evs} loading={events.loading} error={events.error} onRetry={events.reload} emptyTitle="No licence events yet"
          columns={[{ key: 'at', header: 'When', render: (r) => fmtDateTime(r.at) }, { key: 'type', header: 'Event', render: (r) => <StatusChip status={r.type} /> }, { key: 'by', header: 'By' }, { key: 'note', header: 'Details' }]} />
      )}
    </Box>
  );
}
