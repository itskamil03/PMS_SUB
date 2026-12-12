'use client';
import { useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import { Building2, Pencil, Trash2, UserPlus, UserCog } from 'lucide-react';
import { Panel, StatusChip } from '@/components/ui';
import { InitialsAvatar, Tag } from '@/components/ui/kit';
import DataTable from '@/components/DataTable';
import { Field } from '@/components/Form';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { useListTools } from './ListTools';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const LEVELS = ['Full Access', 'Manage Only', 'View Only'];
const LEVEL_TONE = { 'Full Access': 'blue', 'Manage Only': 'purple', 'View Only': 'green' };
const EMPTY = { user_id: '', companies: [], level: 'Full Access', valid_from: '', valid_to: '', notify: true, override: false, is_default: false };

const statusOf = (r) => (!r.active ? 'Inactive' : r.valid_to && r.valid_to < localDate() ? 'Expired' : r.valid_from && r.valid_from > localDate() ? 'Scheduled' : 'Active');
const validity = (r) => (r.valid_from || r.valid_to ? `${r.valid_from ? fmtDate(r.valid_from) : 'Any time'} – ${r.valid_to ? fmtDate(r.valid_to) : 'No expiry'}` : 'No expiry');

export default function CompanyAccess({ store, admins, companies }) {
  const { can } = useAuth(); const toast = useToast(); const confirm = useConfirm();
  const [v, setV] = useState(EMPTY); const [editing, setEditing] = useState(null); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const canAdd = can('admin', 'add'); const canEdit = can('admin', 'edit'); const canDelete = can('admin', 'delete');

  const rows = useMemo(() => store.rows.map((r) => ({ ...r, status: statusOf(r), validity_text: validity(r) })), [store.rows]);
  const userOpts = useMemo(() => [...new Set(rows.map((r) => r.user_name))].sort(), [rows]);
  const companyOpts = useMemo(() => [...new Set(rows.map((r) => r.company_name))].sort(), [rows]);

  const list = useListTools({ rows, searchKeys: ['user_name', 'company_name'], placeholder: 'Search by user or company…', filters: [{ key: 'user_name', label: 'All Users', options: userOpts }, { key: 'company_name', label: 'All Companies', options: companyOpts }], onRefresh: store.reload });

  const submit = async () => {
    const errs = {};
    if (!v.user_id) errs.user_id = 'Select an admin user.';
    if (!v.companies.length) errs.companies = 'Select at least one company.';
    if (v.valid_from && v.valid_to && v.valid_to < v.valid_from) errs.valid_to = 'To date must be after From date.';
    setErrors(errs); if (Object.keys(errs).length) return;
    const user = admins.find((a) => a.id === Number(v.user_id));
    setBusy(true);
    try {
      let made = 0; let skipped = 0;
      for (const c of v.companies) {
        const body = { user_id: user.id, user_name: user.name, company_id: c.id, company_name: c.name, level: v.level, valid_from: v.valid_from, valid_to: v.valid_to, active: true, is_default: v.is_default, notify: v.notify };
        if (editing) { await store.update(editing, body); made += 1; continue; }
        const dup = store.rows.filter((r) => r.user_id === user.id && r.company_id === c.id);
        if (dup.length && !v.override) { skipped += 1; continue; }
        for (const d of dup) await store.remove(d.id);
        await store.create(body); made += 1;
      }
      if (skipped) toast.error(`${skipped} company access already exists for ${user.name}. Tick "Override existing access" to replace it.`);
      if (made) toast.success(editing ? 'Access updated' : `Access assigned to ${user.name} for ${made} ${made === 1 ? 'company' : 'companies'}`);
      if (made || !skipped) { setV(EMPTY); setEditing(null); }
    } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };

  const edit = (r) => { setEditing(r.id); setErrors({}); setV({ user_id: r.user_id, companies: companies.filter((c) => c.id === r.company_id), level: r.level, valid_from: r.valid_from || '', valid_to: r.valid_to || '', notify: false, override: false, is_default: Boolean(r.is_default) }); };
  const remove = async (r) => {
    if (!(await confirm({ title: 'Remove access?', message: `${r.user_name} will no longer have ${r.level.toLowerCase()} to ${r.company_name}.`, confirmLabel: 'Remove', danger: true }))) return;
    try { await store.remove(r.id); toast.success('Access removed'); } catch (e) { toast.error(getErrorMessage(e)); }
  };

  const columns = [
    { key: 'n', header: '#', width: 40, render: (r) => rows.findIndex((x) => x.id === r.id) + 1 },
    { key: 'user_name', header: 'Admin User', render: (r) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><InitialsAvatar name={r.user_name} size={30} /><b>{r.user_name}</b></Box> },
    { key: 'company_name', header: 'Company', render: (r) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Building2 size={16} color={neutral[500]} />{r.company_name}</Box> },
    { key: 'level', header: 'Access Level', render: (r) => <Tag tone={LEVEL_TONE[r.level]}>{r.level}</Tag> },
    { key: 'validity_text', header: 'Validity', render: (r) => <Box sx={{ whiteSpace: 'nowrap' }}>{r.validity_text}</Box> },
    { key: 'status', header: 'Status', render: (r) => <StatusChip status={r.status} tone={r.status === 'Active' ? 'success' : r.status === 'Expired' ? 'danger' : 'neutral'} /> },
    { key: 'actions', header: 'Actions', align: 'right', render: (r) => (
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        {canEdit && <Tooltip title="Edit"><IconButton size="small" aria-label="Edit access" onClick={() => edit(r)}><Pencil size={16} /></IconButton></Tooltip>}
        {canDelete && <Tooltip title="Remove"><IconButton size="small" aria-label="Remove access" onClick={() => remove(r)} sx={{ color: 'error.main' }}><Trash2 size={16} /></IconButton></Tooltip>}
      </Box>
    ) },
  ];

  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '360px minmax(0, 1fr)' }, alignItems: 'start' }}>
      <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><UserCog size={22} color="#1557D6" /><Box><div>{editing ? 'Edit Access' : 'Access Assignment'}</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Assign or manage company access for admin users.</Typography></Box></Box>}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Field label="Select Admin User" name="user_id" value={v.user_id} onChange={set} errors={errors} required select disabled={Boolean(editing)}>
            {admins.filter((a) => a.active).map((a) => <MenuItem key={a.id} value={a.id}>{a.name} ({a.role_name})</MenuItem>)}
          </Field>
          <Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Select Companies <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
            <Autocomplete multiple size="small" options={companies} value={v.companies} disabled={Boolean(editing)} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, val) => set('companies', val)} renderValue={(val, getProps) => val.map((o, i) => { const { key, ...p } = getProps({ index: i }); return <Chip key={key} size="small" label={o.name} {...p} sx={{ bgcolor: '#DCEAFD', color: '#1557D6', fontWeight: 500 }} />; })}
              renderInput={(p) => <TextField {...p} placeholder={v.companies.length ? '' : 'Search companies'} error={Boolean(errors.companies)} helperText={errors.companies} />} />
          </Box>
          <Field label="Access Level" name="level" value={v.level} onChange={set} required select>{LEVELS.map((l) => <MenuItem key={l} value={l}>{l}</MenuItem>)}</Field>
          <Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Access Validity (Optional)</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField size="small" type="date" label="From Date" value={v.valid_from} onChange={(e) => set('valid_from', e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'aria-label': 'From date' } }} />
              <TextField size="small" type="date" label="To Date" value={v.valid_to} onChange={(e) => set('valid_to', e.target.value)} error={Boolean(errors.valid_to)} helperText={errors.valid_to} slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'aria-label': 'To date' } }} />
            </Box>
          </Box>
          <Box>
            <FormControlLabel control={<Checkbox size="small" checked={v.notify} onChange={(e) => set('notify', e.target.checked)} />} label="Send access notification to user" sx={{ display: 'flex' }} />
            {!editing && <FormControlLabel control={<Checkbox size="small" checked={v.override} onChange={(e) => set('override', e.target.checked)} />} label="Override existing access" sx={{ display: 'flex' }} />}
            <FormControlLabel control={<Checkbox size="small" checked={v.is_default} onChange={(e) => set('is_default', e.target.checked)} />} label="Set as default company access" sx={{ display: 'flex' }} />
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {editing && <Button variant="outlined" onClick={() => { setEditing(null); setV(EMPTY); setErrors({}); }} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>}
            <Button fullWidth variant="contained" startIcon={<UserPlus size={18} />} onClick={submit} disabled={busy || (editing ? !canEdit : !canAdd)}>{busy ? 'Saving…' : editing ? 'Save Changes' : 'Assign Access'}</Button>
          </Box>
        </Box>
      </Panel>
      <Panel actions={list.tools} title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Building2 size={22} color="#1557D6" /><Box><div>Company Access List</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>View and manage company access assigned to administrators.</Typography></Box></Box>}>
        <DataTable key={list.key} columns={columns} rows={list.shown} loading={store.loading} error={store.error} onRetry={store.reload} emptyTitle="No company access assigned" emptyDescription="Use the form to give an admin user access to companies." pageSize={8} noun="records" />
      </Panel>
    </Box>
  );
}
