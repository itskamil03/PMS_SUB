'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Skeleton, TextField, Typography } from '@mui/material';
import { CalendarDays, CheckCircle2, Mail, MoreVertical, Pencil, Phone, Plus, Power, RotateCcw, Search, ShieldCheck, Repeat, UserCheck, UserX, Users, X, Clock, KeyRound } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, StatCard } from '@/components/ui';
import Pager from '@/components/Pager';
import { InitialsAvatar } from '@/components/ui/kit';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { RoleTag, describePerms, normalizePerms } from '../roles/_shared';
import UserDialog, { ResetPasswordDialog } from './_UserDialog';

const PAGE = 10;

function StatusChip({ status }) {
  const on = status === 'Active';
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.3, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, color: on ? '#15803D' : '#DC2626', bgcolor: on ? '#DDF3E5' : '#FCE0E0', whiteSpace: 'nowrap' }}>
      <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: on ? '#22A06B' : '#DC2626' }} />{status}
    </Box>
  );
}

function ChangeRoleDialog({ user, roles, onClose, onSaved }) {
  const toast = useToast();
  const [role, setRole] = useState(String(user.role));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api.patch(`/admin-users/${user.id}`, { role: Number(role) }); toast.success('Role changed'); onSaved(); } catch (e) { toast.error(getErrorMessage(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Change role for {user.name}</DialogTitle>
      <DialogContent><TextField select fullWidth size="small" label="Role" value={role} onChange={(e) => setRole(e.target.value)} sx={{ mt: 1 }}>
        {roles.filter((r) => r.active || r.id === user.role).map((r) => <MenuItem key={r.id} value={String(r.id)}>{r.name}</MenuItem>)}
      </TextField></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={save} disabled={busy || Number(role) === user.role}>Change role</Button></DialogActions>
    </Dialog>
  );
}

function DetailsPanel({ u, role, canEdit, onClose, onEdit, onChangeRole }) {
  const lines = role ? describePerms(normalizePerms(role.permissions)) : [];
  return (
    <Box sx={{ bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', boxShadow: '0 2px 8px rgba(15,40,100,0.05)', p: 2.5, position: 'sticky', top: 16 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 15.5 }}>User Details</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close details"><X size={18} /></IconButton>
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', mb: 2 }}>
        <InitialsAvatar name={u.name} size={52} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center' }}><Typography sx={{ fontWeight: 600, fontSize: 15 }}>{u.name}</Typography><StatusChip status={u.active ? 'Active' : 'Inactive'} /></Box>
          {u.designation && <Typography variant="body2" sx={{ color: neutral[500] }}>{u.designation}</Typography>}
          <Box sx={{ mt: 0.5 }}><RoleTag name={u.role_name} /></Box>
        </Box>
      </Box>
      {[[Mail, u.email], [Phone, u.mobile || '—'], [CalendarDays, `Created On: ${fmtDateTime(u.created_at)}`], [Clock, `Last Login: ${u.last_login ? fmtDateTime(u.last_login) : 'Never'}`]].map(([Icon, text], i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', py: 0.6, fontSize: 13, wordBreak: 'break-all' }}><Icon size={17} color={neutral[500]} />{text}</Box>
      ))}
      <Box sx={{ borderTop: `1px solid ${neutral[100]}`, mt: 1.5, pt: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}><ShieldCheck size={18} color="#1557D6" /><Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>Assigned Roles & Permissions</Typography></Box>
        <Box sx={{ mb: 1 }}><RoleTag name={u.role_name} /></Box>
        {lines.length ? lines.map((l) => (
          <Box key={l} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', py: 0.5, fontSize: 12.5 }}><CheckCircle2 size={16} color="#15803D" style={{ flexShrink: 0, marginTop: 2 }} />{l}</Box>
        )) : <Typography variant="body2" sx={{ color: neutral[500] }}>This role has no permissions.</Typography>}
      </Box>
      {canEdit && (
        <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
          <Button fullWidth variant="outlined" startIcon={<Pencil size={15} />} onClick={onEdit} sx={{ bgcolor: '#fff', color: '#1557D6' }}>Edit User</Button>
          <Button fullWidth variant="outlined" startIcon={<Repeat size={15} />} onClick={onChangeRole} sx={{ bgcolor: '#fff', color: '#1557D6' }}>Change Role</Button>
        </Box>
      )}
    </Box>
  );
}

function AdminUsers() {
  const { can, user: me } = useAuth();
  const router = useRouter(); const params = useSearchParams();
  const toast = useToast();
  const users = useApi('/admin-users'); const roles = useApi('/roles');
  const [q, setQ] = useState(''); const [roleF, setRoleF] = useState(''); const [statusF, setStatusF] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState(null); const [closed, setClosed] = useState(false);
  const [dlg, setDlg] = useState(null); // {} add, user edit
  const [changeRole, setChangeRole] = useState(null); const [reset, setReset] = useState(null);
  const [menu, setMenu] = useState(null);
  const wantsNew = params.get('new') === '1';
  useEffect(() => { if (wantsNew) { if (can('admin', 'add')) setDlg({}); router.replace('/admin/users'); } }, [wantsNew]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => users.data || [], [users.data]);
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return all.filter((u) => (!n || [u.name, u.email, u.mobile].some((x) => String(x || '').toLowerCase().includes(n))) && (!roleF || String(u.role) === roleF) && (!statusF || (statusF === 'active') === u.active));
  }, [all, q, roleF, statusF]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const visible = rows.slice((page - 1) * PAGE, page * PAGE);
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const selected = all.find((u) => u.id === sel) || (closed ? null : all[0] || null);
  const selRole = (roles.data || []).find((r) => r.id === selected?.role);
  const active = all.filter((u) => u.active).length;
  const rolesUsed = new Set(all.map((u) => u.role)).size;
  const canEdit = can('admin', 'edit');
  const isSuper = me?.role === 1;
  const refresh = () => { users.reload(); roles.reload(); };
  const resetFilters = () => { setQ(''); setRoleF(''); setStatusF(''); setPage(1); };

  const toggle = async (u) => { try { await api.patch(`/admin-users/${u.id}`, { active: !u.active }); toast.success(u.active ? 'User deactivated' : 'User activated'); users.reload(); } catch (e) { toast.error(getErrorMessage(e)); } };

  if (users.error) return <ErrorState message={users.error} onRetry={users.reload} />;
  return (
    <>
      <PageHeader title="Admin Users" description="Manage platform administrator users, assign roles and control access." />
      <Box sx={{ display: 'grid', gap: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, minmax(0, 200px)) 1fr' }, mb: 2.5 }}>
        <StatCard label="Total Users" value={all.length} icon={Users} tone="blue" loading={users.loading} />
        <StatCard label="Active Users" value={active} icon={UserCheck} tone="green" loading={users.loading} />
        <StatCard label="Inactive Users" value={all.length - active} icon={UserX} tone="red" loading={users.loading} />
        <StatCard label="Roles Assigned" value={rolesUsed} icon={ShieldCheck} tone="purple" loading={users.loading} />
        {can('admin', 'add') && <Box sx={{ display: 'flex', justifyContent: { xs: 'flex-start', lg: 'flex-end' } }}><Button variant="contained" size="large" startIcon={<Plus size={18} />} onClick={() => setDlg({})} sx={{ px: 4 }}>Add New User</Button></Box>}
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: selected ? '1fr 340px' : '1fr' }, alignItems: 'start' }}>
        <Box sx={{ bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', boxShadow: '0 2px 8px rgba(15,40,100,0.05)', p: 2.5, minWidth: 0 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
            <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name, email or mobile..." sx={{ flex: '2 1 240px' }}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search users' } }} />
            <TextField select size="small" value={roleF} onChange={(e) => { setRoleF(e.target.value); setPage(1); }} sx={{ flex: '1 1 150px' }} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filter by role' } }}>
              <MenuItem value="">All Roles</MenuItem>
              {(roles.data || []).map((r) => <MenuItem key={r.id} value={String(r.id)}>{r.name}</MenuItem>)}
            </TextField>
            <TextField select size="small" value={statusF} onChange={(e) => { setStatusF(e.target.value); setPage(1); }} sx={{ flex: '1 1 150px' }} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filter by status' } }}>
              <MenuItem value="">All Status</MenuItem><MenuItem value="active">Active</MenuItem><MenuItem value="inactive">Inactive</MenuItem>
            </TextField>
            <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={resetFilters} sx={{ bgcolor: '#fff', color: neutral[900] }}>Reset</Button>
          </Box>
          {users.loading ? [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={52} />) : !rows.length ? (
            <EmptyState icon={Users} title={all.length ? 'No users match' : 'No admin users'} description={all.length ? 'Try a different search or reset the filters.' : 'Add the first admin user.'} />
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 820 }}>
                <Box component="thead" sx={{ bgcolor: '#F1F5FB', '& th': { py: 1.25, px: 1, textAlign: 'left', fontSize: 12.5, fontWeight: 600, color: neutral[800] } }}>
                  <tr><th>#</th><th>User</th><th>Email</th><th>Mobile</th><th>Role</th><th>Status</th><th>Last Login</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
                </Box>
                <tbody>
                  {visible.map((u, i) => (
                    <Box component="tr" key={u.id} onClick={() => { setSel(u.id); setClosed(false); }} sx={{ cursor: 'pointer', borderTop: `1px solid ${neutral[100]}`, bgcolor: selected?.id === u.id ? '#EEF4FE' : 'transparent', '&:hover': { bgcolor: '#F7FAFE' }, '& td': { py: 1, px: 1 } }}>
                      <td>{(page - 1) * PAGE + i + 1}</td>
                      <td><Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 500 }}><InitialsAvatar name={u.name} size={32} />{u.name}</Box></td>
                      <td style={{ wordBreak: 'break-all' }}>{u.email}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{u.mobile || '—'}</td>
                      <td><RoleTag name={u.role_name} /></td>
                      <td><StatusChip status={u.active ? 'Active' : 'Inactive'} /></td>
                      <td style={{ minWidth: 110 }}>{u.last_login ? fmtDateTime(u.last_login) : 'Never'}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {canEdit && <IconButton size="small" aria-label={`Edit ${u.name}`} onClick={(e) => { e.stopPropagation(); setDlg(u); }}><Pencil size={16} /></IconButton>}
                        {canEdit && <IconButton size="small" aria-label={`More actions for ${u.name}`} onClick={(e) => { e.stopPropagation(); setMenu({ el: e.currentTarget, row: u }); }}><MoreVertical size={16} /></IconButton>}
                      </td>
                    </Box>
                  ))}
                </tbody>
              </Box>
            </Box>
          )}
          {!users.loading && rows.length > 0 && <Pager count={rows.length} page={page - 1} size={PAGE} onPage={(p) => setPage(p + 1)} noun="users" sx={{ px: 0, mt: 1 }} />}
        </Box>
        {selected && <DetailsPanel u={selected} role={selRole} canEdit={canEdit} onClose={() => { setClosed(true); setSel(null); }} onEdit={() => setDlg(selected)} onChangeRole={() => setChangeRole(selected)} />}
      </Box>

      <Menu open={Boolean(menu)} anchorEl={menu?.el} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setDlg(menu.row); setMenu(null); }}><ListItemIcon><Pencil size={16} /></ListItemIcon>Edit user</MenuItem>
        <MenuItem disabled={menu?.row.id === me?.id} onClick={() => { setChangeRole(menu.row); setMenu(null); }}><ListItemIcon><Repeat size={16} /></ListItemIcon>Change role</MenuItem>
        {isSuper && <MenuItem onClick={() => { setReset(menu.row); setMenu(null); }}><ListItemIcon><KeyRound size={16} /></ListItemIcon>Reset password</MenuItem>}
        <MenuItem disabled={menu?.row.id === me?.id} onClick={() => { toggle(menu.row); setMenu(null); }}><ListItemIcon><Power size={16} /></ListItemIcon>{menu?.row.active ? 'Deactivate' : 'Activate'}</MenuItem>
      </Menu>
      {dlg && <UserDialog row={dlg} roles={roles.data || []} me={me} isSuper={isSuper} onClose={() => setDlg(null)} onSaved={() => { setDlg(null); refresh(); }} />}
      {changeRole && <ChangeRoleDialog user={changeRole} roles={roles.data || []} onClose={() => setChangeRole(null)} onSaved={() => { setChangeRole(null); refresh(); }} />}
      {reset && <ResetPasswordDialog user={reset} onClose={() => setReset(null)} />}
    </>
  );
}

export default function AdminUsersPage() {
  return <Suspense fallback={null}><AdminUsers /></Suspense>;
}
