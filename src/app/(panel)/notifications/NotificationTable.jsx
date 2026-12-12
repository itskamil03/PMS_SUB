'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { AlertTriangle, Archive, ArchiveRestore, Bell, CheckCheck, CreditCard, Eye, KeyRound, Layers, MailOpen, MoreVertical, Search, Settings, Trash2, TrendingUp } from 'lucide-react';
import { EmptyState } from '@/components/ui';
import Pager from '@/components/Pager';
import DateRangeField from '@/components/DateRangeField';
import { TabPills, Tag } from '@/components/ui/kit';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { NOTIFICATION_TYPES } from '@/lib/alerts';
import { neutral } from '@/theme/tokens';

export const TYPE_ICON = { Licence: KeyRound, Subscription: Layers, Payment: CreditCard, Usage: TrendingUp, System: Settings };
const TYPE_TONE = { Licence: 'blue', Subscription: 'purple', Payment: 'green', Usage: 'amber', System: 'grey' };
const TYPE_BG = { Licence: ['#DCEAFD', '#1557D6'], Subscription: ['#EAE0FB', '#6D3FD6'], Payment: ['#DDF3E5', '#15803D'], Usage: ['#FDE9CF', '#C2610C'], System: ['#E4ECFA', '#1557D6'] };
const STATUS_STYLE = { 'Action Required': ['#FCE0E0', '#DC2626'], Warning: ['#FDE9CF', '#C2610C'], Informational: ['#DDF3E5', '#15803D'], Reminder: ['#EAE0FB', '#6D3FD6'], Sent: ['#DCEAFD', '#1557D6'] };
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const last30 = () => { const e = new Date(); const b = new Date(); b.setDate(e.getDate() - 30); return [isoDay(b), isoDay(e)]; };
const prefixed = (label) => ({ displayEmpty: true, renderValue: (v) => `${label}: ${v || 'All'}` });

export function StatusLabel({ status }) {
  const [bg, fg] = STATUS_STYLE[status] || ['#EDF0F5', '#4F5668'];
  return <Box component="span" sx={{ display: 'inline-block', px: 1.5, py: 0.35, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, bgcolor: bg, color: fg, whiteSpace: 'nowrap' }}>{status}</Box>;
}

export function TypeIcon({ type, size = 38, alert }) {
  if (alert) return <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: '#FCE0E0', color: '#DC2626', display: 'grid', placeItems: 'center', flexShrink: 0 }}><AlertTriangle size={Math.round(size * 0.5)} aria-label="Action required" /></Box>;
  const Icon = TYPE_ICON[type] || Bell; const [bg, fg] = TYPE_BG[type] || TYPE_BG.System;
  return <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: bg, color: fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon size={Math.round(size * 0.48)} /></Box>;
}

const sel = { minWidth: 150 };

/** Table of notifications with tabs, filters, bulk select and per-row actions. `hub` is the useNotifications() result. */
export default function NotificationTable({ hub, canEdit, pageSize = 10 }) {
  const toast = useToast();
  const { items, companies, loading } = hub;
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [status, setStatus] = useState(''); const [company, setCompany] = useState(''); const [range, setRange] = useState(last30);
  const [page, setPage] = useState(1); const [size, setSize] = useState(pageSize);
  const [picked, setPicked] = useState([]);
  const [menu, setMenu] = useState(null); const [detail, setDetail] = useState(null);

  const live = useMemo(() => items.filter((n) => !n.archived), [items]);
  const count = (t) => (t === 'all' ? live.length : live.filter((n) => n.type === t).length);
  const rows = useMemo(() => {
    const from = range[0] ? new Date(`${range[0]}T00:00:00`).getTime() : 0;
    const to = range[1] && range[1] < isoDay(new Date()) ? new Date(`${range[1]}T23:59:59`).getTime() : 0;
    const needle = q.trim().toLowerCase();
    return items.filter((n) => {
      if (status === 'Archived' ? !n.archived : n.archived) return false;
      if (tab !== 'all' && n.type !== tab) return false;
      if (type && n.type !== type) return false;
      if (status === 'Unread' ? n.read : (status && status !== 'Archived' && n.status !== status)) return false;
      if (company && n.company !== company && n.company !== 'All Companies') return false;
      if (from && new Date(n.at).getTime() < from) return false;
      if (to && new Date(n.at).getTime() > to) return false;
      return !needle || `${n.title} ${n.text} ${n.company}`.toLowerCase().includes(needle);
    });
  }, [items, tab, q, type, status, company, range]);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages);
  const visible = rows.slice((cur - 1) * size, cur * size);
  const allOn = visible.length > 0 && visible.every((n) => picked.includes(n.id));
  const reset = (fn) => (v) => { fn(v); setPage(1); };

  const run = async (fn) => { try { await fn(); } catch (e) { toast.error(getErrorMessage(e)); } };
  const bulk = async (fn, msg) => { const ids = picked; if (await fn(ids)) { toast.success(msg(ids.length)); setPicked([]); } };
  const open = (n) => { setDetail(n); if (canEdit && !n.read) hub.setRead([n.id]); };

  return (
    <Box>
      <TabPills value={tab} onChange={reset(setTab)} sx={{ mb: 2 }} tabs={[{ key: 'all', label: `All Notifications (${count('all')})`, icon: Bell }, ...NOTIFICATION_TYPES.map((t) => ({ key: t, label: `${t} (${count(t)})`, icon: TYPE_ICON[t] }))]} />
      <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', mb: 2 }}>
        <TextField size="small" value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search notifications..." sx={{ flex: '1 1 220px', minWidth: 200, bgcolor: '#fff' }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search notifications' } }} />
        <TextField select size="small" value={type} onChange={(e) => reset(setType)(e.target.value)} sx={{ ...sel, bgcolor: '#fff' }} slotProps={{ select: prefixed('Type') }}><MenuItem value="">All</MenuItem>{NOTIFICATION_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
        <TextField select size="small" value={status} onChange={(e) => reset(setStatus)(e.target.value)} sx={{ ...sel, bgcolor: '#fff' }} slotProps={{ select: prefixed('Status') }}><MenuItem value="">All</MenuItem>{['Action Required', 'Warning', 'Informational', 'Reminder', 'Sent', 'Unread', 'Archived'].map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
        <TextField select size="small" value={company} onChange={(e) => reset(setCompany)(e.target.value)} sx={{ ...sel, minWidth: 190, bgcolor: '#fff' }} slotProps={{ select: prefixed('Company') }}><MenuItem value="">All</MenuItem>{companies.filter((c) => c !== 'All Companies').map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <DateRangeField from={range[0]} to={range[1]} onChange={(a, b) => reset(setRange)([a, b])} label="Date Range: All time" width={240} />
      </Box>
      {picked.length > 0 && canEdit && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5, p: 1, px: 1.5, borderRadius: '10px', bgcolor: '#EAF1FE' }}>
          <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{picked.length} selected</Typography>
          <Button size="small" startIcon={<CheckCheck size={15} />} onClick={() => bulk((ids) => hub.setRead(ids, true), (n) => `${n} marked as read`)}>Mark as read</Button>
          {status === 'Archived'
            ? <Button size="small" startIcon={<ArchiveRestore size={15} />} onClick={() => bulk((ids) => hub.setArchived(ids, false), (n) => `${n} restored`)}>Restore</Button>
            : <Button size="small" startIcon={<Archive size={15} />} onClick={() => bulk((ids) => hub.setArchived(ids, true), (n) => `${n} archived`)}>Archive</Button>}
          <Button size="small" color="inherit" onClick={() => setPicked([])}>Clear</Button>
        </Box>
      )}
      <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '14px', bgcolor: '#fff', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15,40,100,0.05)' }}>
        {!loading && rows.length === 0 ? <EmptyState icon={Bell} title={items.length ? 'No notifications match' : 'All clear'} description={items.length ? 'Try a different search or clear the filters.' : 'Nothing needs your attention right now.'} /> : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox"><Checkbox size="small" checked={allOn} indeterminate={!allOn && visible.some((n) => picked.includes(n.id))} onChange={(e) => setPicked(e.target.checked ? [...new Set([...picked, ...visible.map((n) => n.id)])] : picked.filter((id) => !visible.some((n) => n.id === id)))} slotProps={{ input: { 'aria-label': 'Select all' } }} /></TableCell>
                  {['Notification', 'Type', 'Company', 'Received On', 'Status'].map((h) => <TableCell key={h}>{h}</TableCell>)}<TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((n) => (
                  <TableRow key={n.id} hover sx={{ '&:last-child td': { borderBottom: 0 }, bgcolor: n.read ? 'transparent' : '#F7FAFF' }}>
                    <TableCell padding="checkbox"><Checkbox size="small" checked={picked.includes(n.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, n.id] : picked.filter((id) => id !== n.id))} slotProps={{ input: { 'aria-label': `Select ${n.title}` } }} /></TableCell>
                    <TableCell sx={{ maxWidth: 380 }}>
                      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                        <TypeIcon type={n.type} alert={n.status === 'Action Required'} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: n.read ? 600 : 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 0.75 }}>{n.title}{!n.read && <Box component="span" aria-label="Unread" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: '#1557D6', flexShrink: 0 }} />}</Typography>
                          <Typography variant="body2" sx={{ color: neutral[600], fontSize: 12.5, lineHeight: 1.35 }}>{n.text}</Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell><Tag tone={TYPE_TONE[n.type]}>{n.type}</Tag></TableCell>
                    <TableCell sx={{ fontSize: 12.5 }}>{n.company}</TableCell>
                    <TableCell sx={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{fmtDateTime(n.at)}</TableCell>
                    <TableCell><StatusLabel status={n.status} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <IconButton size="small" aria-label="View notification" onClick={() => open(n)}><Eye size={17} /></IconButton>
                      {canEdit && <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, n })}><MoreVertical size={17} /></IconButton>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
        <Pager count={rows.length} page={cur - 1} size={size} onPage={(p) => setPage(p + 1)} onSize={(n) => { setSize(n); setPage(1); }} noun="notifications" />
      </Box>
      <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {menu && <MenuItem onClick={() => { const n = menu.n; setMenu(null); run(() => hub.setRead([n.id], !n.read)); }}><ListItemIcon><MailOpen size={16} /></ListItemIcon>{menu.n.read ? 'Mark as unread' : 'Mark as read'}</MenuItem>}
        {menu && <MenuItem onClick={() => { const n = menu.n; setMenu(null); run(() => hub.setArchived([n.id], !n.archived)); }}><ListItemIcon>{menu.n.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}</ListItemIcon>{menu.n.archived ? 'Restore' : 'Archive'}</MenuItem>}
        {menu?.n.manual && <MenuItem sx={{ color: 'error.main' }} onClick={() => { const n = menu.n; setMenu(null); run(async () => { await hub.removeManual(n.manualId); toast.success('Notification deleted'); }); }}><ListItemIcon><Trash2 size={16} color="#DC2626" /></ListItemIcon>Delete</MenuItem>}
      </Menu>
      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        {detail && (<>
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><TypeIcon type={detail.type} />{detail.title}</DialogTitle>
          <DialogContent>
            <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}><Tag tone={TYPE_TONE[detail.type]}>{detail.type}</Tag><StatusLabel status={detail.status} /></Box>
            <Typography sx={{ mb: 2, whiteSpace: 'pre-wrap' }}>{detail.text}</Typography>
            <Typography variant="body2" sx={{ color: neutral[600] }}>Company: {detail.company}</Typography>
            <Typography variant="body2" sx={{ color: neutral[600] }}>Received: {fmtDateTime(detail.at)}</Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            {detail.href && <Button component={Link} href={detail.href} variant="contained">Open related page</Button>}
            <Button onClick={() => setDetail(null)}>Close</Button>
          </DialogActions>
        </>)}
      </Dialog>
    </Box>
  );
}
