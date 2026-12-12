'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { Info, Layers, Save, Users } from 'lucide-react';
import { Field } from '@/components/Form';
import { Panel } from '@/components/ui';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { useToast } from '@/components/ui/feedback';
import { neutral } from '@/theme/tokens';
import { PermissionMatrix, PermissionSummary, TEMPLATES, blankPerms, normalizePerms } from './_shared';

const SETTINGS = [
  ['own_companies_only', 'Allow role to manage assigned companies only', 'Users with this role only see the companies assigned to them under Access Control.'],
  ['restrict_billing', 'Restrict access to sensitive billing data', 'Hides amounts and payment details from this role.'],
  ['system', 'Make this a system role (cannot be deleted)', 'System roles are protected from deletion. Cannot be changed after the role is created.'],
];

/** Create (role undefined) or edit a role: information, additional settings, module permissions. */
export default function RoleForm({ role }) {
  const router = useRouter();
  const toast = useToast();
  const editing = Boolean(role);
  const [v, setV] = useState({ name: role?.name || '', description: role?.description || '', active: role ? role.active : true, own_companies_only: Boolean(role?.own_companies_only), restrict_billing: Boolean(role?.restrict_billing), system: Boolean(role?.system) });
  const [perms, setPerms] = useState(role ? normalizePerms(role.permissions) : blankPerms());
  const [tpl, setTpl] = useState('');
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async () => {
    const er = {};
    if (!v.name.trim()) er.name = 'Role name is required';
    if (!v.description.trim()) er.description = 'Description is required';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = { name: v.name.trim(), description: v.description.trim(), active: v.active, own_companies_only: v.own_companies_only, restrict_billing: v.restrict_billing, ...(role?.locked ? {} : { permissions: perms }) };
      if (editing) await api.patch(`/roles/${role.id}`, body); else await api.post('/roles', { ...body, system: v.system });
      toast.success(editing ? 'Role updated' : 'Role created');
      router.push('/admin/roles');
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); setBusy(false); }
  };

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(320px, 0.8fr) 1.7fr' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Info size={20} color="#1557D6" />Role Information</Box>}>
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Field name="name" label="Role Name" required value={v.name} onChange={set} errors={errors} placeholder="e.g. Operations Manager" />
              <Box>
                <Field name="description" label="Description" required multiline rows={4} value={v.description} onChange={(k, val) => set(k, val.slice(0, 250))} errors={errors} />
                <Typography variant="body2" sx={{ textAlign: 'right', color: neutral[500], mt: 0.5 }}>{v.description.length} / 250</Typography>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Role Status</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Switch checked={v.active} disabled={role?.locked} onChange={(e) => set('active', e.target.checked)} slotProps={{ input: { 'aria-label': 'Role active' } }} />
                  <Typography sx={{ fontSize: 13 }}>{v.active ? 'Active (Role will be available for user assignment)' : 'Inactive (Role cannot be assigned)'}</Typography>
                </Box>
              </Box>
            </Box>
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Users size={20} color="#1557D6" />Additional Settings</Box>}>
            {SETTINGS.map(([k, label, tip]) => (
              <Box key={k} sx={{ display: 'flex', alignItems: 'center' }}>
                <FormControlLabel sx={{ flex: 1 }} label={label} control={<Checkbox checked={v[k]} disabled={k === 'system' && editing} onChange={(e) => set(k, e.target.checked)} />} />
                <Tooltip title={tip}><Box sx={{ display: 'inline-flex', color: neutral[400] }}><Info size={16} /></Box></Tooltip>
              </Box>
            ))}
          </Panel>
        </Box>

        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Layers size={20} color="#1557D6" />Module Permissions</Box>}
          actions={!role?.locked && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>Permission Template:</Typography>
              <TextField select size="small" value={tpl} onChange={(e) => { setTpl(e.target.value); const t = TEMPLATES.find((x) => x.key === e.target.value); if (t) setPerms(t.build()); }} sx={{ minWidth: 170 }} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Permission template' } }}>
                <MenuItem value="" disabled>Select Template</MenuItem>
                {TEMPLATES.map((t) => <MenuItem key={t.key} value={t.key}>{t.label}</MenuItem>)}
              </TextField>
            </Box>
          )}>
          <PermissionMatrix perms={perms} onChange={(p) => { setPerms(p); setTpl(''); }} readOnly={role?.locked} />
          <Box sx={{ display: 'flex', gap: 1.5, p: 2, mt: 2, borderRadius: '12px', bgcolor: '#EAF1FE', border: '1px solid #D5E3FC' }}>
            <Info size={22} color="#1557D6" style={{ flexShrink: 0, marginTop: 2 }} />
            <Box><Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>Selected Permissions Summary</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>This role will have access to: <PermissionSummary perms={perms} /></Typography></Box>
          </Box>
        </Panel>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 3 }}>
        <Button variant="outlined" onClick={() => router.push('/admin/roles')} disabled={busy} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>
        <Button variant="contained" startIcon={<Save size={16} />} onClick={submit} disabled={busy}>{busy ? 'Saving…' : editing ? 'Update Role' : 'Create Role'}</Button>
      </Box>
    </>
  );
}
