'use client';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Menu, MenuItem, Radio, RadioGroup, Switch, TextField, Tooltip, Typography, Autocomplete, Chip } from '@mui/material';
import { CheckCircle2, Eye, FileText, Info, KeyRound, Mail, MessageSquare, QrCode, RefreshCw, RotateCcw, Trash2, Users } from 'lucide-react';
import { Panel, StatusChip } from '@/components/ui';
import { IconBadge, InfoNote, InitialsAvatar, SaveBar } from '@/components/ui/kit';
import DataTable from '@/components/DataTable';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { METHOD_LABELS, TWO_FACTOR_DEFAULTS } from './lib';

const TONE = { Enabled: 'success', 'Pending Setup': 'warning', Disabled: 'neutral', 'Not set up': 'neutral' };
const METHOD_ROWS = [['method_email', Mail, 'OTP via Email', 'Receive a one-time password on registered email.'], ['method_sms', MessageSquare, 'OTP via SMS', 'Receive a one-time password on registered mobile.'], ['method_app', QrCode, 'Authenticator App', 'Use apps like Google Authenticator, Microsoft Authenticator.']];

export default function TwoFactor({ cfg, store, rows, roles }) {
  const { can } = useAuth(); const toast = useToast(); const confirm = useConfirm();
  const [menu, setMenu] = useState(null); // { el, row }
  const v = cfg.value; const set = cfg.set; const canEdit = can('admin', 'edit');
  const methods = Object.keys(METHOD_LABELS).filter((k) => v[k]);

  const save = async () => { try { await cfg.save(); toast.success('2FA policy saved'); } catch (e) { toast.error(getErrorMessage(e)); } };
  const write = async (r, patch, ok) => {
    try { if (r.id) await store.update(r.id, patch); else await store.create({ user_id: r.user_id, status: 'Disabled', method: '', last_enabled: null, ...patch }); toast.success(ok); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const markEnabled = (r, method) => { setMenu(null); write(r, { status: 'Enabled', method, last_enabled: new Date().toISOString() }, `2FA marked as enabled for ${r.user_name}`); };
  const [codeCounts, setCodeCounts] = useState({});
  const [dlg, setDlg] = useState(null); // { kind: 'codes' | 'reset' | 'view', row?, codes? }
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const loadCounts = useCallback(async () => { try { setCodeCounts(await api.get('/two-factor/recovery-codes')); } catch { setCodeCounts({}); } }, []);
  useEffect(() => { loadCounts(); }, [loadCounts]);

  const doReset = async (r) => {
    setBusy(true);
    try { await api.post('/two-factor/reset', { user_id: r.user_id }); await store.reload(); await loadCounts(); toast.success(`2FA reset for ${r.user_name}; status is now Not set up`); setDlg(null); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const reset = async (r) => { if (await confirm({ title: 'Reset 2FA?', message: `${r.user_name} will be set to "Not set up", their recovery codes are cleared and they must set up two-factor authentication again.`, confirmLabel: 'Reset 2FA' })) doReset(r); };
  const remove = async (r) => {
    if (!r.id) { toast.info(`${r.user_name} has no 2FA record to remove.`); return; }
    if (await confirm({ title: 'Remove 2FA record?', message: `Two-factor authentication will be switched off for ${r.user_name} and their 2FA record removed.`, confirmLabel: 'Remove', danger: true })) {
      try { await store.remove(r.id); toast.success(`2FA record removed for ${r.user_name}`); } catch (e) { toast.error(getErrorMessage(e)); }
    }
  };
  const generate = async (r) => {
    setBusy(true);
    try { const res = await api.post(`/two-factor/recovery-codes/${r.user_id}`, {}); setDlg({ kind: 'codes', row: r, codes: res.codes }); await loadCounts(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const closeDlg = () => { setDlg(null); setPick(null); };
  const left = (r) => codeCounts[r.user_id] || 0;

  const columns = [
    { key: 'n', header: '#', width: 40, render: (r) => rows.indexOf(r) + 1 },
    { key: 'user_name', header: 'User', render: (r) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><InitialsAvatar name={r.user_name} size={30} /><b>{r.user_name}</b></Box> },
    { key: 'role_name', header: 'Role' },
    { key: 'status', header: '2FA Status', render: (r) => <StatusChip status={r.status} tone={TONE[r.status]} /> },
    { key: 'method', header: 'Method', render: (r) => r.method || '—' },
    { key: 'last_enabled', header: 'Last Enabled', render: (r) => (r.last_enabled ? fmtDateTime(r.last_enabled) : '—') },
    { key: 'actions', header: 'Actions', align: 'right', render: (r) => (
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', whiteSpace: 'nowrap' }}>
        <Tooltip title="View details"><IconButton size="small" aria-label="View 2FA details" onClick={() => setDlg({ kind: 'view', row: r })}><Eye size={16} color="#1557D6" /></IconButton></Tooltip>
        {canEdit && <Tooltip title="Mark as enabled"><span><IconButton size="small" aria-label="Mark 2FA enabled" disabled={!methods.length} onClick={(e) => setMenu({ el: e.currentTarget, row: r })}><CheckCircle2 size={16} color="#15803D" /></IconButton></span></Tooltip>}
        {canEdit && <Tooltip title="Reset 2FA (Not set up)"><IconButton size="small" aria-label="Reset 2FA" onClick={() => reset(r)}><RotateCcw size={16} color="#1557D6" /></IconButton></Tooltip>}
        {canEdit && <Tooltip title="Remove 2FA record"><IconButton size="small" aria-label="Remove 2FA record" onClick={() => remove(r)} sx={{ color: 'error.main' }}><Trash2 size={16} /></IconButton></Tooltip>}
      </Box>
    ) },
  ];

  return (
    <>
            <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '400px minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><KeyRound size={22} color="#1557D6" /><Box><div>2FA Policy Configuration</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Configure and enforce two-factor authentication for admin users.</Typography></Box></Box>}>
          <FormControlLabel control={<Switch checked={Boolean(v.enabled)} onChange={(e) => set('enabled', e.target.checked)} />} label={<b>Enable Two-Factor Authentication (2FA)</b>} labelPlacement="start" sx={{ display: 'flex', justifyContent: 'space-between', ml: 0, mb: 1 }} />
          <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Enforcement Mode <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
          <RadioGroup value={v.enforcement} onChange={(e) => set('enforcement', e.target.value)}>
            <FormControlLabel value="all" control={<Radio size="small" />} label="Mandatory for all admin users" />
            <FormControlLabel value="optional" control={<Radio size="small" />} label="Optional (users can enable 2FA)" />
            <FormControlLabel value="roles" control={<Radio size="small" />} label="Require for specific roles only" />
          </RadioGroup>
          {v.enforcement === 'roles' && (
            <Autocomplete multiple size="small" sx={{ mb: 1 }} options={roles} value={roles.filter((r) => (v.role_ids || []).includes(r.id))} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, val) => set('role_ids', val.map((r) => r.id))}
              renderValue={(val, getProps) => val.map((o, i) => { const { key, ...p } = getProps({ index: i }); return <Chip key={key} size="small" label={o.name} {...p} />; })} renderInput={(p) => <TextField {...p} placeholder="Select roles" />} />
          )}
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, mt: 1, mb: 0.75 }}>Authentication Methods</Typography>
          {METHOD_ROWS.map(([k, Icon, title, desc]) => (
            <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1, mb: 0.75, border: `1px solid ${neutral[100]}`, borderRadius: '10px' }}>
              <IconBadge icon={Icon} size={34} />
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{title}</Typography><Typography variant="caption" sx={{ color: neutral[500] }}>{desc}</Typography></Box>
              <Switch checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} slotProps={{ input: { 'aria-label': title } }} />
            </Box>
          ))}
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, mt: 1.5 }}>Additional Settings</Typography>
          <FormControlLabel control={<Checkbox size="small" checked={Boolean(v.show_recovery_codes)} onChange={(e) => set('show_recovery_codes', e.target.checked)} />} label="Show backup recovery codes during 2FA setup" sx={{ display: 'flex' }} />
          <FormControlLabel control={<Checkbox size="small" checked={Boolean(v.allow_regenerate)} onChange={(e) => set('allow_regenerate', e.target.checked)} />} label="Allow admin to regenerate recovery codes" sx={{ display: 'flex' }} />
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <FormControlLabel control={<Checkbox size="small" checked={Boolean(v.require_new_device)} onChange={(e) => set('require_new_device', e.target.checked)} />} label="Require 2FA on every new device / browser" sx={{ mr: 0.5 }} />
            <Tooltip title="Stored policy only: this demo does not ask for a code at sign-in, so it is not enforced."><Info size={15} color={neutral[400]} /></Tooltip>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FormControlLabel control={<Checkbox size="small" checked={Boolean(v.remember_device)} onChange={(e) => set('remember_device', e.target.checked)} />} label="Remember this device for" sx={{ mr: 0 }} />
            <TextField select size="small" value={v.remember_days || 30} onChange={(e) => set('remember_days', Number(e.target.value))} disabled={!v.remember_device} sx={{ width: 84 }} slotProps={{ htmlInput: { 'aria-label': 'Remember days' } }}>
              {[7, 14, 30, 60, 90].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
            <Typography variant="body2">days</Typography>
            <Tooltip title="Stored policy only: not enforced by this demo."><Info size={15} color={neutral[400]} /></Tooltip>
          </Box>
        </Panel>
        <Box>
        <Panel sx={{ mb: 2.5 }} title={<Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.25, flexWrap: 'wrap' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><KeyRound size={22} color="#1557D6" /><Box><div>Recovery &amp; Help</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Manage recovery options for users who cannot access their 2FA device.</Typography></Box></Box>
          {canEdit && <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined" startIcon={<FileText size={16} />} onClick={() => setDlg({ kind: 'codes' })} sx={{ bgcolor: '#fff' }}>View Recovery Codes</Button>
            <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={() => setDlg({ kind: 'reset' })} sx={{ bgcolor: '#fff' }}>Reset 2FA (User)</Button>
          </Box>}</Box>} />
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Users size={22} color="#1557D6" /><Box><div>Users 2FA Status</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>View and manage two-factor authentication status for admin users. Use Reset 2FA when someone loses their device.</Typography></Box></Box>}>
          <DataTable columns={columns} rows={rows} searchKeys={['user_name', 'email', 'mobile']} searchPlaceholder="Search by name, email or mobile…" filters={[{ key: 'status', label: 'All Status', options: ['Enabled', 'Pending Setup', 'Not set up', 'Disabled'] }]} emptyTitle="No admin users" pageSize={8} noun="users" toolbarExtra={<Tooltip title="Refresh"><IconButton aria-label="Refresh" onClick={() => { store.reload(); loadCounts(); }}><RefreshCw size={18} color="#1557D6" /></IconButton></Tooltip>} />
        </Panel>
        </Box>
      </Box>
      <Dialog open={Boolean(dlg)} onClose={closeDlg} fullWidth maxWidth="xs">
        {dlg?.kind === 'view' && (<>
          <DialogTitle>2FA details</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 1 }}>
            {[['User', dlg.row.user_name], ['Email', dlg.row.email], ['Role', dlg.row.role_name], ['Status', dlg.row.status], ['Method', dlg.row.method || '—'], ['Last enabled', dlg.row.last_enabled ? fmtDateTime(dlg.row.last_enabled) : '—'], ['Unused recovery codes', left(dlg.row)]].map(([k, val]) => (
              <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><Typography variant="body2" sx={{ color: neutral[500] }}>{k}</Typography><Typography variant="body2" sx={{ fontWeight: 500 }}>{val}</Typography></Box>
            ))}
          </DialogContent>
          <DialogActions><Button onClick={closeDlg}>Close</Button></DialogActions>
        </>)}
        {dlg?.kind === 'codes' && !dlg.codes && (<>
          <DialogTitle>View Recovery Codes</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ mb: 1.5 }}>Codes are stored only as hashes, so they cannot be displayed again. Generating a set creates 8 new one-time codes, shown once, and invalidates the previous set.</Typography>
            <Autocomplete size="small" options={rows} value={pick} onChange={(_, val) => setPick(val)} getOptionLabel={(o) => `${o.user_name} (${left(o)} unused codes)`} isOptionEqualToValue={(a, b) => a.user_id === b.user_id} renderInput={(p) => <TextField {...p} label="User" />} />
          </DialogContent>
          <DialogActions><Button onClick={closeDlg}>Cancel</Button><Button variant="contained" disabled={!pick || busy} onClick={() => generate(pick)}>Generate codes</Button></DialogActions>
        </>)}
        {dlg?.kind === 'codes' && dlg.codes && (<>
          <DialogTitle>Recovery codes for {dlg.row.user_name}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ color: 'error.main', mb: 1.5 }}>Copy these now. They will not be shown again. Each code works once.</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, fontFamily: 'monospace', fontSize: 14, p: 1.5, bgcolor: neutral[50], borderRadius: '10px' }}>{dlg.codes.map((c) => <span key={c}>{c}</span>)}</Box>
          </DialogContent>
          <DialogActions><Button onClick={() => { navigator.clipboard?.writeText(dlg.codes.join('\n')); toast.success('Codes copied'); }}>Copy all</Button><Button variant="contained" onClick={closeDlg}>Done</Button></DialogActions>
        </>)}
        {dlg?.kind === 'reset' && (<>
          <DialogTitle>Reset 2FA (User)</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ mb: 1.5 }}>Use this when a user loses their device. Their status becomes &quot;Not set up&quot; and their recovery codes are cleared.</Typography>
            <Autocomplete size="small" options={rows} value={pick} onChange={(_, val) => setPick(val)} getOptionLabel={(o) => `${o.user_name} (${o.status})`} isOptionEqualToValue={(a, b) => a.user_id === b.user_id} renderInput={(p) => <TextField {...p} label="User" />} />
          </DialogContent>
          <DialogActions><Button onClick={closeDlg}>Cancel</Button><Button variant="contained" color="error" disabled={!pick || busy} onClick={() => doReset(pick)}>Reset 2FA</Button></DialogActions>
        </>)}
      </Dialog>
      <Menu open={Boolean(menu)} anchorEl={menu?.el} onClose={() => setMenu(null)}>
        {methods.map((k) => <MenuItem key={k} onClick={() => markEnabled(menu.row, METHOD_LABELS[k])}>Enabled via {METHOD_LABELS[k]}</MenuItem>)}
      </Menu>
      <Box sx={{ mt: 2.5 }}><InfoNote icon={Info} title="Important Note">Two-factor authentication adds an additional layer of security. This demo records each user&apos;s 2FA status and the policy; it does not send OTPs or ask for a code at sign-in.</InfoNote></Box>
      {canEdit && <SaveBar onReset={() => cfg.setValue({ ...cfg.value, ...TWO_FACTOR_DEFAULTS })} onSave={save} busy={cfg.busy} saveLabel="Save Changes" />}
    </>
  );
}
