'use client';
import { useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, InputAdornment, MenuItem, Radio, RadioGroup, TextField, Tooltip, Typography } from '@mui/material';
import { Clock, Copy, Info, Pencil, Plus, RefreshCw, Search, Settings, ShieldCheck, Trash2 } from 'lucide-react';
import { Panel, StatusChip } from '@/components/ui';
import { InfoNote, SaveBar, Tag } from '@/components/ui/kit';
import DataTable from '@/components/DataTable';
import { Field } from '@/components/Form';
import { useAuth } from '@/contexts/AuthContext';
import { useConfig } from '@/hooks/useConfig';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';
import { POLICY_RULES, POLICY_TONE, POLICY_TYPES } from './lib';

const EMPTY = { name: '', type: 'Data Access', description: '', apply_to: 'all', targets: [], rules: [], active: true };
const APPLY = [['all', 'All Admin Users'], ['users', 'Selected Users'], ['roles', 'Selected Roles']];
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

/** Business hours used by the two time-based rules (config/access-hours). */
function BusinessHours({ cfg }) {
  const { can } = useAuth(); const v = cfg.value;
  if (!v) return null;
  const days = (v.days || []).map(Number); const canEdit = can('admin', 'edit');
  const toggle = (d) => cfg.set('days', days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  return (
    <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Clock size={22} color="#1557D6" /><Box><div>Business hours</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Used by the sign-in and delete rules above. Server clock. Saved with Save Changes.</Typography></Box></Box>}>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" type="time" label="From" value={v.start || ''} onChange={(e) => cfg.set('start', e.target.value)} disabled={!canEdit} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="time" label="Until" value={v.end === '24:00' ? '23:59' : v.end || ''} onChange={(e) => cfg.set('end', e.target.value)} disabled={!canEdit} slotProps={{ inputLabel: { shrink: true } }} />
        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>{DAYS.map(([d, l]) => <Chip key={d} label={l} clickable={canEdit} color={days.includes(d) ? 'primary' : 'default'} variant={days.includes(d) ? 'filled' : 'outlined'} onClick={() => canEdit && toggle(d)} />)}</Box>
      </Box>
    </Panel>
  );
}

export default function AccessPolicy({ store, admins, roles, companies }) {
  const { can } = useAuth(); const toast = useToast(); const confirm = useConfirm();
  const [v, setV] = useState(EMPTY); const [editing, setEditing] = useState(null); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const canAdd = can('admin', 'add'); const canEdit = can('admin', 'edit'); const canDelete = can('admin', 'delete');
  const pool = { users: admins, roles, companies }[v.apply_to] || [];
  const hours = useConfig('access-hours');
  const [q, setQ] = useState(''); const [typeF, setTypeF] = useState('');

  const rows = useMemo(() => store.rows.map((p) => {
    const list = { users: admins, roles, companies }[p.apply_to];
    const names = list ? (p.targets || []).map((id) => list.find((x) => x.id === id)?.name).filter(Boolean) : [];
    const labels = (p.rules || []).map((k) => POLICY_RULES.find((r) => r[0] === k)?.[1]).filter(Boolean);
    return { ...p, applied: p.apply_to === 'all' ? 'All Admin Users' : names.join(', ') || '—', summary: labels.length ? labels.join('; ') : 'No rules selected (nothing is enforced)', status: p.active ? 'Active' : 'Inactive' };
  }), [store.rows, admins, roles, companies]);

  const shown = useMemo(() => rows.filter((r) => (!typeF || r.type === typeF) && (!q.trim() || `${r.name} ${r.type}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, typeF]);
  const resetAll = () => { setEditing(null); setV(EMPTY); setErrors({}); hours.reset(); toast.info('Form and business hours reset to the saved version.'); };
  const saveAll = async () => {
    if (v.name.trim()) { await submit(); return; }
    if (!hours.dirty) { toast.info('Nothing to save. Policies are saved when you press Add Policy / Save Policy.'); return; }
    try { await hours.save(); toast.success('Business hours saved'); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const submit = async () => {
    const errs = {};
    if (!v.name.trim()) errs.name = 'Enter a policy name.';
    if (v.apply_to !== 'all' && !v.targets.length) errs.targets = 'Select at least one.';
    setErrors(errs); if (Object.keys(errs).length) return;
    const body = { name: v.name.trim(), type: v.type, description: v.description.trim(), apply_to: v.apply_to, targets: v.apply_to === 'all' ? [] : v.targets, rules: v.rules, active: v.active };
    setBusy(true);
    try { if (editing) await store.update(editing, body); else await store.create(body); if (hours.dirty) await hours.save(); toast.success(editing ? 'Policy updated' : 'Policy added'); setV(EMPTY); setEditing(null); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const edit = (p) => { setEditing(p.id); setErrors({}); setV({ name: p.name, type: p.type, description: p.description || '', apply_to: p.apply_to, targets: p.targets || [], rules: p.rules || [], active: p.active }); };
  const duplicate = async (p) => { try { const { id: _i, created_at: _c, applied: _a, summary: _s, status: _st, ...rest } = p; await store.create({ ...rest, name: `${p.name} (copy)`, active: false }); toast.success('Policy duplicated (inactive)'); } catch (e) { toast.error(getErrorMessage(e)); } };
  const remove = async (p) => { if (!(await confirm({ title: 'Delete this policy?', message: `"${p.name}" will be removed.`, confirmLabel: 'Delete', danger: true }))) return; try { await store.remove(p.id); toast.success('Policy deleted'); } catch (e) { toast.error(getErrorMessage(e)); } };

  const columns = [
    { key: 'n', header: '#', width: 40, render: (r) => rows.findIndex((x) => x.id === r.id) + 1 },
    { key: 'name', header: 'Policy Name', render: (r) => <b>{r.name}</b> },
    { key: 'type', header: 'Policy Type', render: (r) => <Tag tone={POLICY_TONE[r.type] || 'grey'}>{r.type}</Tag> },
    { key: 'applied', header: 'Applied To' },
    { key: 'summary', header: 'Rules Summary' },
    { key: 'status', header: 'Status', render: (r) => <StatusChip status={r.status} tone={r.active ? 'success' : 'neutral'} /> },
    { key: 'actions', header: 'Actions', align: 'right', render: (r) => (
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', whiteSpace: 'nowrap' }}>
        {canEdit && <Tooltip title="Edit"><IconButton size="small" aria-label="Edit policy" onClick={() => edit(r)}><Pencil size={16} /></IconButton></Tooltip>}
        {canAdd && <Tooltip title="Duplicate"><IconButton size="small" aria-label="Duplicate policy" onClick={() => duplicate(r)}><Copy size={16} /></IconButton></Tooltip>}
        {canDelete && <Tooltip title="Delete"><IconButton size="small" aria-label="Delete policy" onClick={() => remove(r)} sx={{ color: 'error.main' }}><Trash2 size={16} /></IconButton></Tooltip>}
      </Box>
    ) },
  ];

  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '380px minmax(0, 1fr)' }, alignItems: 'start' }}>
      <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Settings size={22} color="#1557D6" /><Box><div>{editing ? 'Edit Policy' : 'Access Policy Configuration'}</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Create and manage access control policies for admin users.</Typography></Box></Box>}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
            <Field label="Policy Name" name="name" value={v.name} onChange={set} errors={errors} required />
            <Field label="Policy Type" name="type" value={v.type} onChange={set} required select>{POLICY_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
          </Box>
          <Field label="Description" name="description" value={v.description} onChange={(k, x) => set(k, x.slice(0, 250))} multiline rows={3} helper={`${v.description.length} / 250`} />
          <Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 500, color: neutral[800] }}>Apply To <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
            <RadioGroup row value={v.apply_to} onChange={(e) => { set('apply_to', e.target.value); set('targets', []); }}>
              {APPLY.map(([k, l]) => <FormControlLabel key={k} value={k} control={<Radio size="small" />} label={l} sx={{ width: '48%' }} />)}
            </RadioGroup>
            {v.apply_to !== 'all' && (
              <Autocomplete multiple size="small" options={pool} value={pool.filter((o) => v.targets.includes(o.id))} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, val) => set('targets', val.map((o) => o.id))}
                renderValue={(val, getProps) => val.map((o, i) => { const { key, ...p } = getProps({ index: i }); return <Chip key={key} size="small" label={o.name} {...p} />; })}
                renderInput={(p) => <TextField {...p} placeholder="Select…" error={Boolean(errors.targets)} helperText={errors.targets} />} />
            )}
          </Box>
          <Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Policy Rules</Typography>
            {POLICY_RULES.map(([k, label, hint]) => (
              <FormControlLabel key={k} sx={{ display: 'flex', alignItems: 'flex-start', mb: 0.5 }} label={<Box><div>{label}</div><Typography variant="caption" sx={{ color: neutral[500] }}>{hint}</Typography></Box>} control={<Checkbox size="small" checked={v.rules.includes(k)} onChange={(e) => set('rules', e.target.checked ? [...v.rules, k] : v.rules.filter((x) => x !== k))} />} />
            ))}
            <FormControlLabel sx={{ display: 'flex' }} label="Active policy" control={<Checkbox size="small" checked={v.active} onChange={(e) => set('active', e.target.checked)} />} />
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {editing && <Button variant="outlined" onClick={() => { setEditing(null); setV(EMPTY); setErrors({}); }} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>}
            <Button fullWidth variant="contained" startIcon={<Plus size={18} />} onClick={submit} disabled={busy || (editing ? !canEdit : !canAdd)}>{busy ? 'Saving…' : editing ? 'Save Policy' : 'Add Policy'}</Button>
          </Box>
        </Box>
      </Panel>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Panel
          title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><ShieldCheck size={22} color="#1557D6" /><Box><div>Access Policy Rules</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>List of configured access policies and their current status.</Typography></Box></Box>}
          actions={(
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search policy by name or type…" sx={{ width: 240 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
              <TextField select size="small" value={typeF} onChange={(e) => setTypeF(e.target.value)} sx={{ minWidth: 160 }} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Policy type' } }}>
                <MenuItem value="">All Policy Types</MenuItem>
                {POLICY_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
              <Tooltip title="Refresh"><IconButton aria-label="Refresh" onClick={() => { store.reload(); hours.reload(); }}><RefreshCw size={18} color="#1557D6" /></IconButton></Tooltip>
            </Box>
          )}>
          <DataTable key={`${q}|${typeF}`} columns={columns} rows={shown} loading={store.loading} error={store.error} onRetry={store.reload} emptyTitle="No policies yet" pageSize={8} noun="policies" />
        </Panel>
        <BusinessHours cfg={hours} />
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 420px' }}>
        <InfoNote icon={Info} title="Access Policy Notes">
          Every rule above is enforced by the server for the users or roles a policy applies to (inactive policies do nothing). Super Admin is never locked out by the business-hours rules. Policies cannot target companies; use the Company Access tab to assign companies to a user.
        </InfoNote>
          </Box>
          {(canAdd || canEdit) && <SaveBar sx={{ mt: 0 }} onReset={resetAll} onSave={saveAll} busy={busy || hours.busy} saveLabel="Save Changes" />}
        </Box>
      </Box>
    </Box>
  );
}
