'use client';
import { useMemo, useState } from 'react';
import { Autocomplete, Box, Button, Checkbox, FormControlLabel, Switch, IconButton, MenuItem, Radio, RadioGroup, TextField, Tooltip, Typography } from '@mui/material';
import { Layers, MapPin, Pencil, Plus, Trash2, Info } from 'lucide-react';
import { Panel, StatusChip } from '@/components/ui';
import { InfoNote, Tag } from '@/components/ui/kit';
import DataTable from '@/components/DataTable';
import { Field } from '@/components/Form';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { useListTools } from './ListTools';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';
import { isValidIpOrCidr } from './lib';

const EMPTY = { type: 'allow', cidr: '', apply_to: 'all', users: [], company_id: 'all', description: '', active: true };

export default function IpRestrictions({ store, flag, admins, companies }) {
  const { can } = useAuth(); const toast = useToast(); const confirm = useConfirm();
  const [v, setV] = useState(EMPTY); const [editing, setEditing] = useState(null); const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({});
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const canAdd = can('admin', 'add'); const canEdit = can('admin', 'edit'); const canDelete = can('admin', 'delete');

  const rows = useMemo(() => store.rows.map((r) => ({ ...r, type_label: r.type === 'allow' ? 'Allow' : 'Block', applies: r.apply_to === 'specific' ? `Specific Users (${(r.user_ids || []).length})` : 'All Users', company_label: r.company_name || 'All Companies', status: r.active ? 'Active' : 'Inactive' })), [store.rows]);

  const list = useListTools({ rows, searchKeys: ['cidr', 'description'], placeholder: 'Search by IP, description…', filters: [{ key: 'type_label', label: 'All Rule Types', options: ['Allow', 'Block'] }], onRefresh: store.reload });

  const submit = async () => {
    const errs = {};
    if (!isValidIpOrCidr(v.cidr)) errs.cidr = 'Enter a valid IPv4 address (103.24.56.78) or range (103.24.56.0/24).';
    if (v.apply_to === 'specific' && !v.users.length) errs.users = 'Select at least one user.';
    setErrors(errs); if (Object.keys(errs).length) return;
    const co = companies.find((c) => c.id === Number(v.company_id));
    const body = { type: v.type, cidr: v.cidr.trim(), apply_to: v.apply_to, user_ids: v.apply_to === 'specific' ? v.users.map((u) => u.id) : [], company_id: co?.id || null, company_name: co?.name || '', description: v.description.trim(), active: v.active };
    setBusy(true);
    try {
      if (editing) await store.update(editing, body); else await store.create(body);
      toast.success(editing ? 'IP rule updated' : 'IP rule added'); setV(EMPTY); setEditing(null);
    } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const edit = (r) => { setEditing(r.id); setErrors({}); setV({ type: r.type, cidr: r.cidr, apply_to: r.apply_to, users: admins.filter((a) => (r.user_ids || []).includes(a.id)), company_id: r.company_id || 'all', description: r.description || '', active: r.active }); };
  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete this IP rule?', message: `${r.type_label} rule for ${r.cidr} will be removed.`, confirmLabel: 'Delete', danger: true }))) return;
    try { await store.remove(r.id); toast.success('IP rule deleted'); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const toggleEnforce = async (on) => {
    flag.set('enforce_ip_rules', on);
    try { await flag.save(); toast.success(on ? 'IP rules are now enforced at sign-in' : 'IP rules are no longer enforced'); } catch (e) { toast.error(getErrorMessage(e)); flag.reload(); }
  };

  const columns = [
    { key: 'n', header: '#', width: 40, render: (r) => rows.findIndex((x) => x.id === r.id) + 1 },
    { key: 'type_label', header: 'Type', render: (r) => <Tag tone={r.type === 'allow' ? 'green' : 'red'}>{r.type_label}</Tag> },
    { key: 'cidr', header: 'IP Address / Range', render: (r) => <Box sx={{ fontFamily: 'ui-monospace, monospace' }}>{r.cidr}</Box> },
    { key: 'applies', header: 'Applies To' },
    { key: 'company_label', header: 'Company' },
    { key: 'description', header: 'Description' },
    { key: 'status', header: 'Status', render: (r) => <StatusChip status={r.status} tone={r.active ? 'success' : 'neutral'} /> },
    { key: 'actions', header: 'Actions', align: 'right', render: (r) => (
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', whiteSpace: 'nowrap' }}>
        {canEdit && <Tooltip title="Edit"><IconButton size="small" aria-label="Edit rule" onClick={() => edit(r)}><Pencil size={16} /></IconButton></Tooltip>}
        {canDelete && <Tooltip title="Delete"><IconButton size="small" aria-label="Delete rule" onClick={() => remove(r)} sx={{ color: 'error.main' }}><Trash2 size={16} /></IconButton></Tooltip>}
      </Box>
    ) },
  ];

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '380px minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Plus size={22} color="#1557D6" /><Box><div>{editing ? 'Edit IP Rule' : 'Add IP Rule'}</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Allow or block an IP address or an IP range.</Typography></Box></Box>}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            {canEdit && (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, p: 1, borderRadius: '10px', bgcolor: '#F7FAFE', border: `1px solid ${neutral[100]}` }}>
                <Box><Typography sx={{ fontWeight: 500, fontSize: 13 }}>Enforce IP rules at sign-in</Typography><Typography variant="caption" sx={{ color: neutral[500] }}>Rules only apply while this is on. Localhost is always allowed.</Typography></Box>
                <Switch checked={Boolean(flag.value?.enforce_ip_rules)} onChange={(e) => toggleEnforce(e.target.checked)} disabled={flag.busy} slotProps={{ input: { 'aria-label': 'Enforce IP rules at sign-in' } }} />
              </Box>
            )}
            <Box>
              <Typography sx={{ fontSize: 12.5, fontWeight: 500, color: neutral[800] }}>Rule Type <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
              <RadioGroup row value={v.type} onChange={(e) => set('type', e.target.value)}>
                <FormControlLabel value="allow" control={<Radio size="small" />} label="Allow (Whitelist)" />
                <FormControlLabel value="block" control={<Radio size="small" />} label="Block (Blacklist)" />
              </RadioGroup>
            </Box>
            <Field label="IP Address / IP Range" name="cidr" value={v.cidr} onChange={set} errors={errors} required placeholder="e.g. 103.24.56.78 or 103.24.56.0/24" />
            <Field label="Apply To" name="apply_to" value={v.apply_to} onChange={set} required select><MenuItem value="all">All Users</MenuItem><MenuItem value="specific">Specific Users</MenuItem></Field>
            {v.apply_to === 'specific' && (
              <Autocomplete multiple size="small" options={admins} value={v.users} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, val) => set('users', val)}
                renderInput={(p) => <TextField {...p} placeholder="Select users" error={Boolean(errors.users)} helperText={errors.users} />} />
            )}
            <Field label="For Company (Optional)" name="company_id" value={v.company_id} onChange={set} select helper="For your records; the rule is checked at sign-in for the chosen users.">
              <MenuItem value="all">All Companies</MenuItem>{companies.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </Field>
            <Field label="Description" name="description" value={v.description} onChange={(k, val) => set(k, val.slice(0, 250))} multiline rows={3} placeholder="e.g. Office network, VPN, etc." helper={`${v.description.length} / 250`} />
            <FormControlLabel control={<Checkbox size="small" checked={v.active} onChange={(e) => set('active', e.target.checked)} />} label="Active Rule" />
            <Box sx={{ display: 'flex', gap: 1 }}>
              {editing && <Button variant="outlined" onClick={() => { setEditing(null); setV(EMPTY); setErrors({}); }} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>}
              <Button fullWidth variant="contained" startIcon={<Plus size={18} />} onClick={submit} disabled={busy || (editing ? !canEdit : !canAdd)}>{busy ? 'Saving…' : editing ? 'Save Rule' : 'Add IP Rule'}</Button>
            </Box>
          </Box>
        </Panel>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel actions={list.tools} title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Layers size={22} color="#1557D6" /><Box><div>IP Restriction Rules</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Manage allowed and blocked IP addresses and ranges.</Typography></Box></Box>}>
            <DataTable key={list.key} columns={columns} rows={list.shown} loading={store.loading} error={store.error} onRetry={store.reload} emptyTitle="No IP rules yet" emptyDescription="Add a rule with the form." pageSize={8} noun="rules" />
          </Panel>
          <InfoNote icon={Info} title="How IP Restriction Works?">Allow rules give access from specific IPs. Block rules deny access from specific IPs. Block takes precedence over Allow. If there are active allow rules for a user, sign-in is only accepted from those addresses. Rules are only applied while enforcement is switched on.</InfoNote>
        </Box>
      </Box>
    </>
  );
}
