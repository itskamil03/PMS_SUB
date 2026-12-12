'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, IconButton, InputAdornment, Menu, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { Check, Copy, Eye, Layers, MoreVertical, Pencil, Plus, Power, Search, Star, Trash2 } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatusChip } from '@/components/ui';
import Pager from '@/components/Pager';
import { PlanChip, planTheme } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const num = (n) => Number(n).toLocaleString('en-IN');

/** Feature lines for a plan card, derived from its real modules (never invented). */
function features(p, all) {
  const has = (m) => p.modules.includes(m);
  // the biggest cheaper plan whose modules are all included here -> "All Basic Features"
  const base = all.filter((o) => o.id !== p.id && o.price < p.price && o.modules.length && o.modules.every((m) => has(m))).sort((a, b) => b.price - a.price)[0];
  const covered = new Set(base ? base.modules : []);
  const out = [];
  if (base) out.push(`All ${base.name} Features`);
  const add = (label, mods) => { if (mods.some((m) => has(m) && !covered.has(m))) out.push(label); };
  add('Core Project Management', ['Project Management']);
  if (has('Task Management') && has('Issue / Bug Tracking')) add('Task & Issue Tracking', ['Task Management', 'Issue / Bug Tracking']); else { add('Task Management', ['Task Management']); add('Issue / Bug Tracking', ['Issue / Bug Tracking']); }
  add('Kanban & Sprint (Agile)', ['Kanban & Sprint']);
  if (has('Resource Management') && has('Time Tracking')) add('Resource & Time Tracking', ['Resource Management', 'Time Tracking']); else { add('Resource Management', ['Resource Management']); add('Time Tracking', ['Time Tracking']); }
  add('Reports & Analytics', ['Reports & Analytics']);
  add('Document Management', ['Document Management']);
  add('Team Collaboration', ['Team Collaboration']);
  add('Client Management', ['Client Management']);
  if (has('SSO') && has('API Integration')) add('SSO / API Integration', ['SSO', 'API Integration']); else { add('SSO', ['SSO']); add('API Integration', ['API Integration']); }
  return out;
}

export default function PlansPage() {
  const { can } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useApi('/plans');
  const [q, setQ] = useState('');
  const [st, setSt] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [menu, setMenu] = useState(null);
  const go = (p, mode) => router.push(mode === 'edit' ? `/subscriptions/plans/${p.id}/edit` : `/subscriptions/plans/${p.id}/edit?mode=view`);
  const plans = useMemo(() => data || [], [data]);
  const rows = useMemo(() => plans.filter((p) => (!q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase())) && (!st || (p.active ? 'Active' : 'Inactive') === st)), [plans, q, st]);
  const visible = rows.slice(page * size, page * size + size);
  const run = async (fn, ok) => { try { await fn(); toast.success(ok); reload(); } catch (e) { toast.error(getErrorMessage(e)); } };
  const duplicate = (p) => run(() => {
    const { id, companies, created_at, ...rest } = p; // eslint-disable-line no-unused-vars
    return api.post('/plans', { ...rest, name: `${p.name} (Copy)`, code: `${p.code || p.name.slice(0, 3).toUpperCase()}-COPY`, popular: false, active: false });
  }, `Created "${p.name} (Copy)" as an inactive plan`);
  const toggleActive = (p) => run(() => api.patch(`/plans/${p.id}`, { active: !p.active }), p.active ? 'Plan marked inactive' : 'Plan marked active');
  const remove = async (p) => { if (await confirm({ title: `Delete plan "${p.name}"?`, message: 'A plan that companies are using cannot be deleted; mark it inactive instead.', confirmLabel: 'Delete plan', danger: true })) run(() => api.del(`/plans/${p.id}`), 'Plan deleted'); };
  const nw = { whiteSpace: 'nowrap' };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Subscription Plans" description="Create and manage subscription plans for the Project Management Software." icon={Layers}
        actions={can('subscriptions', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/subscriptions/plans/new')}>Create New Plan</Button>} />
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, mb: 3, pt: 1.5 }}>
        {(loading ? [] : plans).map((p) => {
          const t = planTheme(p.name);
          const feats = features(p, plans);
          return (
            <Box key={p.id} sx={{ position: 'relative', p: 2.5, bgcolor: '#fff', borderRadius: '14px', border: `${p.popular ? 2 : 1}px solid ${p.popular ? t.fg : neutral[100]}`, boxShadow: '0 2px 8px rgba(15,40,100,0.06)', display: 'flex', flexDirection: 'column' }}>
              {p.popular && <Box sx={{ position: 'absolute', top: -13, left: '50%', transform: 'translateX(-50%)', px: 1.5, py: 0.35, bgcolor: t.fg, color: '#fff', borderRadius: 999, fontSize: 12, fontWeight: 600, display: 'flex', gap: 0.5, alignItems: 'center', whiteSpace: 'nowrap' }}><Star size={12} fill="#fff" /> Most Popular</Box>}
              <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                <Box sx={{ width: 52, height: 52, borderRadius: '50%', bgcolor: t.soft, color: t.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Layers size={24} /></Box>
                <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: 18, fontWeight: 600 }}>{p.name}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>{p.description}</Typography></Box>
                <StatusChip status={p.active ? 'Active' : 'Inactive'} />
              </Box>
              <Box sx={{ mt: 2, py: 1.25, textAlign: 'center', borderRadius: '10px', background: t.band }}>
                <Typography component="span" sx={{ fontSize: 19, fontWeight: 600 }}>{inr(p.price)}</Typography><Typography component="span" sx={{ fontSize: 14 }}> / {p.billing === 'Monthly' ? 'Month' : 'Year'}</Typography>
              </Box>
              <Box sx={{ my: 2, display: 'grid', gap: 1, flex: 1, alignContent: 'start' }}>
                {[`Up to ${num(p.max_users)} Users`, `Up to ${num(p.max_projects)} Projects`, `${num(p.storage_gb)} GB Storage`, ...feats.slice(0, 5)].map((x) => <Box key={x} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', fontSize: 13 }}><Check size={16} color="#15803D" />{x}</Box>)}
                {feats.length > 5 && <Typography variant="body2" sx={{ color: neutral[500], pl: 3.5 }}>+ {feats.length - 5} more features</Typography>}
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                {can('subscriptions', 'edit') && <Button variant={p.popular ? 'contained' : 'outlined'} startIcon={<Pencil size={15} />} onClick={() => go(p, 'edit')} sx={p.popular ? { bgcolor: t.fg, '&:hover': { bgcolor: t.fg } } : { color: neutral[900], borderColor: neutral[200] }}>Edit Plan</Button>}
                <Button variant="outlined" startIcon={<Eye size={15} />} onClick={() => go(p, 'view')} sx={{ color: p.popular ? t.fg : neutral[900], borderColor: p.popular ? t.fg : neutral[200] }}>View Details</Button>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Layers size={19} color="#1557D6" />All Subscription Plans</Box>} padding={2}
        actions={(
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search plan by name…" sx={{ minWidth: 260 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
            <TextField select size="small" value={st} onChange={(e) => { setSt(e.target.value); setPage(0); }} sx={{ minWidth: 130 }} slotProps={{ select: { displayEmpty: true, renderValue: (v) => `Status: ${v || 'All'}` } }}>
              <MenuItem value="">All</MenuItem><MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem>
            </TextField>
          </Box>
        )}>
        <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: 2, overflow: 'hidden' }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 860 }}>
              <TableHead><TableRow>{['#', 'Plan Name', 'Price (Yearly)', 'User Limit', 'Project Limit', 'Storage Limit', 'Status', 'Created On', 'Actions'].map((h) => <TableCell key={h} align={h === 'Actions' ? 'right' : undefined} sx={nw}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {visible.map((p, i) => (
                  <TableRow key={p.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={nw}>{page * size + i + 1}</TableCell>
                    <TableCell sx={nw}><PlanChip name={p.name} /></TableCell>
                    <TableCell sx={nw}>{inr(p.price)}</TableCell>
                    <TableCell sx={nw}>{num(p.max_users)}</TableCell>
                    <TableCell sx={nw}>{num(p.max_projects)}</TableCell>
                    <TableCell sx={nw}>{num(p.storage_gb)} GB</TableCell>
                    <TableCell sx={nw}><StatusChip status={p.active ? 'Active' : 'Inactive'} /></TableCell>
                    <TableCell sx={nw}>{p.created_at ? fmtDate(p.created_at) : '—'}</TableCell>
                    <TableCell align="right" sx={nw}>
                      <Tooltip title="View"><IconButton size="small" onClick={() => go(p, 'view')}><Eye size={16} /></IconButton></Tooltip>
                      {can('subscriptions', 'edit') && <Tooltip title="Edit"><IconButton size="small" onClick={() => go(p, 'edit')}><Pencil size={16} /></IconButton></Tooltip>}
                      {can('subscriptions', 'add') && <Tooltip title="Duplicate"><IconButton size="small" onClick={() => duplicate(p)}><Copy size={16} /></IconButton></Tooltip>}
                      <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, p })}><MoreVertical size={16} /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
                {!visible.length && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 3, color: neutral[500] }}>{loading ? 'Loading…' : 'No plans match.'}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
          <Pager count={rows.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun="plans" />
        </Box>
      </Panel>
      <Menu open={Boolean(menu)} anchorEl={menu?.el} onClose={() => setMenu(null)} onClick={() => setMenu(null)}>
        <MenuItem onClick={() => go(menu.p, 'view')}><Eye size={15} style={{ marginRight: 8 }} />View Details</MenuItem>
        {can('subscriptions', 'edit') && <MenuItem onClick={() => go(menu.p, 'edit')}><Pencil size={15} style={{ marginRight: 8 }} />Edit Plan</MenuItem>}
        {can('subscriptions', 'add') && <MenuItem onClick={() => duplicate(menu.p)}><Copy size={15} style={{ marginRight: 8 }} />Duplicate</MenuItem>}
        {can('subscriptions', 'edit') && <MenuItem onClick={() => toggleActive(menu.p)}><Power size={15} style={{ marginRight: 8 }} />{menu?.p.active ? 'Mark Inactive' : 'Mark Active'}</MenuItem>}
        {can('subscriptions', 'delete') && <MenuItem onClick={() => remove(menu.p)} sx={{ color: 'error.main' }}><Trash2 size={15} style={{ marginRight: 8 }} />Delete</MenuItem>}
      </Menu>
    </>
  );
}
