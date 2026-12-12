'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, Button, Checkbox, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Skeleton, TextField, Typography } from '@mui/material';
import { Check, Crown, History, Info, KeyRound, MoreVertical, Pencil, Plus, Power, Search, ShieldCheck, ShieldOff, Trash2, Users, XCircle } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { InitialsAvatar, TabPills } from '@/components/ui/kit';
import { InfoRow } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { PermissionMatrix, blankPerms, countFlags, fullPerms, normalizePerms } from './_shared';

const roleIcon = (r) => (r.system ? Crown : r.active ? ShieldCheck : ShieldOff);

function PermissionsTab({ role, canEdit, onSaved }) {
  const toast = useToast();
  const [perms, setPerms] = useState(() => normalizePerms(role.permissions));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setPerms(normalizePerms(role.permissions)); }, [role]);
  const dirty = JSON.stringify(perms) !== JSON.stringify(normalizePerms(role.permissions));
  const save = async () => {
    setBusy(true);
    try { await api.patch(`/roles/${role.id}`, { permissions: perms }); toast.success('Permissions saved'); onSaved(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 15 }}>Module Permissions</Typography>
        {canEdit && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 12.5 }}>
            Select:
            <Button size="small" variant="outlined" startIcon={<Checkbox size="small" checked sx={{ p: 0 }} />} onClick={() => setPerms(fullPerms())} sx={{ color: neutral[900] }}>All</Button>
            <Button size="small" variant="outlined" startIcon={<Checkbox size="small" checked={false} sx={{ p: 0 }} />} onClick={() => setPerms(blankPerms())} sx={{ color: neutral[900] }}>None</Button>
          </Box>
        )}
      </Box>
      <PermissionMatrix perms={perms} onChange={setPerms} readOnly={!canEdit} />
      {role.locked && <Typography variant="body2" sx={{ color: neutral[500], mt: 1.5 }}>Super Admin always keeps full access and cannot be reduced.</Typography>}
      {canEdit && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setPerms(normalizePerms(role.permissions))} disabled={!dirty} sx={{ bgcolor: '#fff', color: neutral[900] }}>Reset to Default</Button>
          <Button variant="contained" onClick={save} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save Permissions'}</Button>
        </Box>
      )}
    </Box>
  );
}

function InfoTab({ role }) {
  const yes = (v) => (v ? 'Yes' : 'No');
  return (
    <Box>
      <InfoRow label="Role name">{role.name}</InfoRow>
      <InfoRow label="Description">{role.description || '—'}</InfoRow>
      <InfoRow label="Status">{role.active ? 'Active (available for user assignment)' : 'Inactive'}</InfoRow>
      <InfoRow label="Assigned users">{String(role.users)}</InfoRow>
      <InfoRow label="Permissions enabled">{String(countFlags(normalizePerms(role.permissions)))}</InfoRow>
      <InfoRow label="Manage assigned companies only">{yes(role.own_companies_only)}</InfoRow>
      <InfoRow label="Restrict sensitive billing data">{yes(role.restrict_billing)}</InfoRow>
      <InfoRow label="System role (cannot be deleted)">{yes(role.system)}</InfoRow>
    </Box>
  );
}

function UsersTab({ role }) {
  const { data, loading, error, reload } = useApi('/admin-users');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading) return <Skeleton height={120} />;
  const rows = (data || []).filter((u) => u.role === role.id);
  if (!rows.length) return <EmptyState icon={Users} title="No users have this role" description="Assign it from Admin Users." />;
  return (
    <Box>
      {rows.map((u) => (
        <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.25, borderBottom: `1px solid ${neutral[100]}` }}>
          <InitialsAvatar name={u.name} />
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{u.name}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{u.email}</Typography></Box>
          <Typography variant="body2" sx={{ color: neutral[500] }}>{fmtDateTime(u.last_login)}</Typography>
          <StatusChip status={u.active ? 'Active' : 'Inactive'} />
        </Box>
      ))}
    </Box>
  );
}

function LogsTab({ role }) {
  const { data, loading, error, reload } = useApi('/activity-logs');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading) return <Skeleton height={120} />;
  const rows = (data || []).filter((l) => l.module === 'Admin & Access' && (l.role === role.name || String(l.details || '').includes(role.name))).slice(0, 20);
  if (!rows.length) return <EmptyState icon={History} title="No activity yet" description="Changes to this role and actions by its users appear here." />;
  return (
    <Box>
      {rows.map((l) => (
        <Box key={l.id} sx={{ display: 'flex', gap: 1.5, py: 1.25, borderBottom: `1px solid ${neutral[100]}`, alignItems: 'baseline' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{l.action}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{l.user}{l.details ? ` · ${l.details}` : ''}</Typography></Box>
          <Typography variant="body2" sx={{ color: neutral[500], whiteSpace: 'nowrap' }}>{fmtDateTime(l.at)}</Typography>
        </Box>
      ))}
    </Box>
  );
}

function Roles() {
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi('/roles');
  const [sel, setSel] = useState(null);
  const [tab, setTab] = useState('perms');
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(null);

  const roles = useMemo(() => data || [], [data]);
  useEffect(() => { if (roles.length && !roles.some((r) => r.id === sel)) setSel(roles[0].id); }, [roles, sel]);
  const role = roles.find((r) => r.id === sel);
  const shown = roles.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const totalPerms = roles.reduce((n, r) => n + countFlags(normalizePerms(r.permissions)), 0);
  const active = roles.filter((r) => r.active).length;

  const toggleActive = async (r) => { try { await api.patch(`/roles/${r.id}`, { active: !r.active }); toast.success(r.active ? 'Role deactivated' : 'Role activated'); reload(); } catch (e) { toast.error(getErrorMessage(e)); } };
  const remove = async (r) => {
    if (!(await confirm({ title: `Delete role "${r.name}"?`, message: 'This cannot be undone. A role that is still assigned to users cannot be deleted.', confirmLabel: 'Delete role', danger: true }))) return;
    try { await api.del(`/roles/${r.id}`); toast.success('Role deleted'); reload(); } catch (e) { toast.error(getErrorMessage(e)); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const canEdit = can('admin', 'edit');
  const tabs = [{ key: 'perms', label: 'Permissions', icon: KeyRound }, { key: 'info', label: 'Role Information', icon: Info }, { key: 'users', label: `Assigned Users${role ? ` (${role.users})` : ''}`, icon: Users }, { key: 'logs', label: 'Activity Logs', icon: History }];

  return (
    <>
      <PageHeader title="Roles & Permissions" description="Create and manage user roles, and configure detailed permissions for each role." />
      <Box sx={{ display: 'grid', gap: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, minmax(0, 230px)) 1fr' }, mb: 2.5 }}>
        <StatCard label="Total Roles" value={roles.length} icon={Users} tone="blue" loading={loading} />
        <StatCard label="Active Roles" value={active} icon={ShieldCheck} tone="green" loading={loading} />
        <StatCard label={roles.length - active === 1 ? 'Inactive Role' : 'Inactive Roles'} value={roles.length - active} icon={XCircle} tone="red" loading={loading} />
        <StatCard label="Total Permissions" value={totalPerms} icon={KeyRound} tone="amber" loading={loading} />
        {can('admin', 'add') && <Box sx={{ display: 'flex', justifyContent: { xs: 'flex-start', lg: 'flex-end' } }}><Button component={Link} href="/admin/roles/new" variant="contained" size="large" startIcon={<Plus size={18} />} sx={{ px: 4 }}>Create New Role</Button></Box>}
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(300px, 0.8fr) 1.6fr' }, alignItems: 'start' }}>
        <Panel title={`Roles (${roles.length})`} padding={2}>
          <TextField size="small" fullWidth value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search role by name..." sx={{ mb: 1.5 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search roles' } }} />
          {loading ? <Skeleton height={200} /> : !shown.length ? <EmptyState title="No roles found" /> : (
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <Box component="thead" sx={{ bgcolor: '#F1F5FB', '& th': { py: 1, px: 1, textAlign: 'left', fontSize: 12.5, color: neutral[700] } }}>
                <tr><th>#</th><th>Role Name</th><th>Users</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
              </Box>
              <tbody>
                {shown.map((r, i) => { const Icon = roleIcon(r); return (
                  <Box component="tr" key={r.id} onClick={() => setSel(r.id)} sx={{ cursor: 'pointer', bgcolor: r.id === sel ? '#E8F0FD' : 'transparent', borderTop: `1px solid ${neutral[100]}`, '&:hover': { bgcolor: r.id === sel ? '#E8F0FD' : '#F7FAFE' }, '& td': { py: 1, px: 1 } }}>
                    <td>{i + 1}</td>
                    <td><Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 500 }}><Icon size={18} color="#1557D6" />{r.name}</Box></td>
                    <td>{r.users}</td>
                    <td><StatusChip status={r.active ? 'Active' : 'Inactive'} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {canEdit && <IconButton size="small" aria-label={`Edit ${r.name}`} onClick={(e) => { e.stopPropagation(); router.push(`/admin/roles/${r.id}/edit`); }}><Pencil size={16} /></IconButton>}
                      <IconButton size="small" aria-label={`More actions for ${r.name}`} onClick={(e) => { e.stopPropagation(); setMenu({ el: e.currentTarget, row: r }); }}><MoreVertical size={16} /></IconButton>
                    </td>
                  </Box>
                ); })}
              </tbody>
            </Box>
          )}
        </Panel>

        {role ? (
          <Panel padding={2.5}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
              <Box sx={{ width: 44, height: 44, borderRadius: '50%', bgcolor: '#DCEAFD', display: 'grid', placeItems: 'center', color: '#1557D6' }}>{(() => { const Icon = roleIcon(role); return <Icon size={22} />; })()}</Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontSize: 15.5, fontWeight: 600 }}>Role Details – {role.name}</Typography>
                <Typography variant="body2" sx={{ color: neutral[600] }}>{role.description || 'No description'}</Typography>
              </Box>
              <StatusChip status={role.active ? 'Active' : 'Inactive'} />
              {canEdit && <IconButton aria-label="Edit role information" onClick={() => router.push(`/admin/roles/${role.id}/edit`)}><Pencil size={18} /></IconButton>}
            </Box>
            <TabPills tabs={tabs} value={tab} onChange={setTab} sx={{ '& > div': { flex: '1 1 120px', minHeight: 42, fontSize: 12.5, px: 1 } }} />
            {tab === 'perms' && <PermissionsTab role={role} canEdit={canEdit && !role.locked} onSaved={reload} />}
            {tab === 'info' && <InfoTab role={role} />}
            {tab === 'users' && <UsersTab role={role} />}
            {tab === 'logs' && <LogsTab role={role} />}
          </Panel>
        ) : !loading && <EmptyState title="No roles yet" />}
      </Box>

      <Menu open={Boolean(menu)} anchorEl={menu?.el} onClose={() => setMenu(null)}>
        {canEdit && <MenuItem onClick={() => { router.push(`/admin/roles/${menu.row.id}/edit`); setMenu(null); }}><ListItemIcon><Pencil size={16} /></ListItemIcon>Edit role</MenuItem>}
        {canEdit && <MenuItem disabled={menu?.row.locked} onClick={() => { toggleActive(menu.row); setMenu(null); }}><ListItemIcon><Power size={16} /></ListItemIcon>{menu?.row.active ? 'Deactivate' : 'Activate'}</MenuItem>}
        {can('admin', 'delete') && <MenuItem disabled={menu?.row.system} sx={{ color: 'error.main' }} onClick={() => { const r = menu.row; setMenu(null); remove(r); }}><ListItemIcon><Trash2 size={16} color="#DC2626" /></ListItemIcon>Delete</MenuItem>}
        {!canEdit && !can('admin', 'delete') && <MenuItem disabled><ListItemIcon><Check size={16} /></ListItemIcon>No actions available</MenuItem>}
      </Menu>
    </>
  );
}

export default function RolesPage() {
  return <Suspense fallback={null}><Roles /></Suspense>;
}
