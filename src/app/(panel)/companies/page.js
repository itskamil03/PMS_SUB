'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, IconButton, InputAdornment, Menu, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { Plus, Building2, CheckCircle2, Clock, Ban, Eye, Pencil, Search, Mail, MoreVertical, RotateCcw, CalendarDays, KeyRound } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, StatCard, StatusChip } from '@/components/ui';
import Pager from '@/components/Pager';
import DateRangeField from '@/components/DateRangeField';
import { CopyKey, PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';

function Companies() {
  const router = useRouter();
  const q0 = useSearchParams().get('q') || '';
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi('/companies');
  const [q, setQ] = useState(q0);
  const [plan, setPlan] = useState('');
  const [status, setStatus] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [menu, setMenu] = useState(null); // { el, c }
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (data || []).filter((c) => (!n || ['name', 'code', 'email', 'contact_name', 'licence_key', 'city', 'phone'].some((k) => String(c[k] ?? '').toLowerCase().includes(n)))
      && (!plan || c.plan_name === plan) && (!status || c.subscription_status === status)
      && (!range.from || String(c.created_at || '').slice(0, 10) >= range.from) && (!range.to || String(c.created_at || '').slice(0, 10) <= range.to));
  }, [data, q, plan, status, range]);
  const visible = rows.slice(page * size, page * size + size);
  const reset = () => { setQ(''); setPlan(''); setStatus(''); setRange({ from: '', to: '' }); setPage(0); };
  const nw = { whiteSpace: 'nowrap' };
  const count = (...st) => (data || []).filter((c) => st.includes(c.subscription_status)).length;
  const heads = ['#', 'Company ID', 'Company Name', 'Contact Person', 'Email', 'Plan', 'Licence Key', 'Validity', 'Status', 'Actions'];
  return (
    <>
      <PageHeader title="Companies" description="Manage registered client companies, view subscription, licence and activation details." icon={Building2} crumb="All Companies"
        actions={can('companies', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/companies/new')}>Add New Company</Button>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Total Companies" value={(data || []).length} icon={Building2} tone="blue" loading={loading} />
        <StatCard label="Active Companies" value={count('Active', 'Expiring')} icon={CheckCircle2} tone="green" loading={loading} />
        <StatCard label="Expiring Soon" value={count('Expiring')} icon={Clock} tone="amber" loading={loading} />
        <StatCard label="Expired / Suspended" value={count('Expired', 'Suspended')} icon={Ban} tone="red" loading={loading} />
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, alignItems: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search by company name, company ID or email…" sx={{ minWidth: 280, flex: '1 1 280px', maxWidth: 420, bgcolor: '#fff' }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
        <TextField select size="small" value={plan} onChange={(e) => { setPlan(e.target.value); setPage(0); }} sx={{ minWidth: 140, bgcolor: '#fff' }} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">All Plans</MenuItem>{['Basic', 'Professional', 'Enterprise'].map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
        </TextField>
        <TextField select size="small" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} sx={{ minWidth: 140, bgcolor: '#fff' }} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">All Status</MenuItem>{['Active', 'Expiring', 'Expired', 'Suspended', 'No subscription'].map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
        </TextField>
        <DateRangeField label="Registration Date" from={range.from} to={range.to} onChange={(from, to) => { setRange({ from, to }); setPage(0); }} width={210} />
        <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={reset} sx={{ bgcolor: '#fff', color: neutral[900], borderColor: neutral[200] }}>Reset</Button>
      </Box>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <Box>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} sx={{ mb: 0.5 }} />)}</Box>
        : rows.length === 0 ? <EmptyState title={(data || []).length ? 'No results' : 'No companies yet'} description={(data || []).length ? 'Try a different search or clear the filters.' : 'Register the first client company to get started.'} />
          : (
            <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: 2, bgcolor: '#fff', overflow: 'hidden' }}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: 1100 }}>
                  <TableHead><TableRow>{heads.map((h) => <TableCell key={h} align={h === 'Actions' ? 'right' : undefined} sx={nw}>{h}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {visible.map((c, i) => (
                      <TableRow key={c.id} hover onClick={() => router.push(`/companies/${c.id}`)} sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={nw}>{page * size + i + 1}</TableCell>
                        <TableCell sx={nw}><Box component="span" sx={{ px: 1.25, py: 0.4, borderRadius: '8px', bgcolor: '#E4EEFD', color: '#1557D6', fontSize: 12.5, fontWeight: 600 }}>{c.code}</Box></TableCell>
                        <TableCell sx={nw}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Building2 size={18} color="#1557D6" /><Box><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{c.name}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{c.city}{c.state ? `, ${c.state}` : ''}</Typography></Box></Box></TableCell>
                        <TableCell sx={nw}><Typography sx={{ fontSize: 13, fontWeight: 500 }}>{c.contact_name}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{c.phone}</Typography></TableCell>
                        <TableCell sx={nw}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5 }}><Mail size={15} color={neutral[500]} />{c.email}</Box></TableCell>
                        <TableCell sx={nw}><PlanChip name={c.plan_name} /></TableCell>
                        <TableCell sx={nw}><CopyKey value={c.licence_key} /></TableCell>
                        <TableCell sx={nw}>{c.valid_from ? <Typography sx={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{fmtDate(c.valid_from)} –<br />{fmtDate(c.valid_to)}</Typography> : '—'}</TableCell>
                        <TableCell sx={nw}><StatusChip status={c.subscription_status} /></TableCell>
                        <TableCell align="right" sx={nw} onClick={(e) => e.stopPropagation()}>
                          <Tooltip title="View"><IconButton size="small" onClick={() => router.push(`/companies/${c.id}`)}><Eye size={16} /></IconButton></Tooltip>
                          {can('companies', 'edit') && <Tooltip title="Edit"><IconButton size="small" onClick={() => router.push(`/companies/${c.id}/edit`)}><Pencil size={16} /></IconButton></Tooltip>}
                          <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, c })}><MoreVertical size={16} /></IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              <Pager count={rows.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun="companies" />
            </Box>
          )}
      <Menu open={Boolean(menu)} anchorEl={menu?.el} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => router.push(`/companies/${menu.c.id}`)}><Eye size={15} style={{ marginRight: 8 }} />View</MenuItem>
        {can('companies', 'edit') && <MenuItem onClick={() => router.push(`/companies/${menu.c.id}/edit`)}><Pencil size={15} style={{ marginRight: 8 }} />Edit</MenuItem>}
        {can('subscriptions', 'add') && <MenuItem onClick={() => router.push(`/subscriptions/assign?company=${menu.c.id}`)}><CalendarDays size={15} style={{ marginRight: 8 }} />Assign Subscription</MenuItem>}
        {can('licences', 'add') && <MenuItem onClick={() => router.push(`/licences/generate?company=${menu.c.id}`)}><KeyRound size={15} style={{ marginRight: 8 }} />Generate Key</MenuItem>}
      </Menu>
    </>
  );
}
export default function CompaniesPage() { return <Suspense><Companies /></Suspense>; }
