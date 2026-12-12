'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, InputAdornment, MenuItem, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { Building2, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Clock, Eye, EyeOff, KeyRound, Lock, Mail, Phone, Save, ShieldCheck, User, UserPlus, Users, X } from 'lucide-react';
import { Field } from '@/components/Form';
import { StatusChip } from '@/components/ui';
import { InitialsAvatar, TabPills } from '@/components/ui/kit';
import { useStore } from '@/hooks/useStore';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { useToast } from '@/components/ui/feedback';
import { fmtDate, fmtDateTime, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { FLAGS, MODULES, RoleTag, normalizePerms } from '../roles/_shared';

const DESIGNATIONS = ['Platform Administrator', 'Operations Manager', 'Account Manager', 'Billing Executive', 'Support Engineer', 'Operations Analyst', 'Compliance Auditor'];
const Section = ({ icon: Icon, title, children }) => (
  <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#fff' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}><Icon size={19} color="#1557D6" /><Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>{title}</Typography></Box>
    {children}
  </Box>
);

export function ResetPasswordDialog({ user, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (pw.length < 8) { setErr('Use at least 8 characters'); return; }
    if (pw !== pw2) { setErr('Passwords do not match'); return; }
    setBusy(true);
    try { await api.post(`/admin-users/${user.id}/reset-password`, { password: pw }); toast.success(`Password reset for ${user.name}`); onClose(); } catch (e) { setErr(getErrorMessage(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Reset password for {user.name}</DialogTitle>
      <DialogContent><Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
        <TextField size="small" type="password" label="New password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} autoComplete="new-password" />
        <TextField size="small" type="password" label="Confirm new password" value={pw2} onChange={(e) => { setPw2(e.target.value); setErr(''); }} autoComplete="new-password" error={Boolean(err)} helperText={err || 'At least 8 characters. The user must change it on next sign-in.'} />
      </Box></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={save} disabled={busy}>Reset password</Button></DialogActions>
    </Dialog>
  );
}

function PasswordField({ name, label, value, onChange, errors }) {
  const [show, setShow] = useState(false);
  return <Field name={name} label={label} required type={show ? 'text' : 'password'} value={value} onChange={onChange} errors={errors} autoComplete="new-password"
    slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton size="small" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</IconButton></InputAdornment> } }} />;
}

const FLAG_TEXT = { view: 'View records and details', add: 'Create new records', edit: 'Edit existing records', delete: 'Delete records', manage: 'Manage settings and approvals' };

/** Read-only, expandable per-module list of what the selected role can do. Permissions belong to the role, not the user. */
function PermissionPreview({ role }) {
  const [open, setOpen] = useState({});
  if (!role) return <Typography variant="body2" sx={{ color: neutral[500] }}>Choose a role to preview its permissions.</Typography>;
  const perms = normalizePerms(role.permissions);
  const all = MODULES.every((m) => FLAGS.every((f) => perms[m.key][f.key]));
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}><Typography sx={{ fontSize: 13, fontWeight: 500 }}>Role Selected:</Typography><RoleTag name={role.name} /></Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 13 }}>Permission Details</Typography>
        <Tooltip title="Permissions come from the selected role and cannot be changed per user. Change the role, or edit the role under Manage Roles."><span>
          <FormControlLabel disabled sx={{ m: 0 }} label={<Typography sx={{ fontSize: 12.5 }}>Select All Permissions</Typography>} control={<Checkbox size="small" disabled checked={all} slotProps={{ input: { 'aria-label': 'Select all permissions (set by the role)' } }} />} />
        </span></Tooltip>
      </Box>
      <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '10px' }}>
        {MODULES.map((m) => { const Icon = m.icon; const on = FLAGS.filter((f) => perms[m.key][f.key]); const isOpen = Boolean(open[m.key]); return (
          <Box key={m.key} sx={{ borderTop: `1px solid ${neutral[100]}`, '&:first-of-type': { borderTop: 0 } }}>
            <Box role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [m.key]: !o[m.key] }))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => ({ ...o, [m.key]: !o[m.key] })); } }}
              sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.5, py: 0.9, cursor: 'pointer', '&:hover': { bgcolor: '#F7FAFE' } }}>
              <Checkbox size="small" checked={on.length > 0} disabled sx={{ p: 0 }} slotProps={{ input: { 'aria-label': `${m.label} access` } }} />
              <Icon size={17} color="#1557D6" />
              <Typography sx={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{m.label}</Typography>
              <Typography variant="body2" sx={{ color: on.length ? neutral[600] : neutral[400], textAlign: 'right' }}>{on.length ? `${on.length} of ${FLAGS.length}` : 'No access'}</Typography>
              {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </Box>
            {isOpen && (
              <Box sx={{ px: 1.5, pb: 1, pl: 6 }}>
                {FLAGS.map((f) => (
                  <Box key={f.key} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25, fontSize: 12.5, color: perms[m.key][f.key] ? neutral[800] : neutral[400] }}>
                    <Checkbox size="small" checked={perms[m.key][f.key]} disabled sx={{ p: 0 }} slotProps={{ input: { 'aria-label': `${m.label} ${f.label}` } }} />{f.label} <Box component="span" sx={{ color: neutral[400] }}>- {FLAG_TEXT[f.key]}</Box>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        ); })}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 1 }}>
        <Typography variant="body2" sx={{ color: neutral[500] }}>Permissions are set by the role, not per user.</Typography>
        <Button component={Link} href="/admin/roles" size="small" startIcon={<ShieldCheck size={14} />}>Manage Roles</Button>
      </Box>
    </Box>
  );
}

function CompanyAccessTab({ userId }) {
  const { rows, loading, error } = useStore('company-access');
  const mine = rows.filter((r) => r.user_id === userId);
  return (
    <Box>
      {error ? <Typography variant="body2" sx={{ color: neutral[500] }}>Company access is not available.</Typography>
        : loading ? <Typography variant="body2">Loading…</Typography>
        : !mine.length ? <Typography variant="body2" sx={{ color: neutral[600] }}>No company-specific access rules for this user.</Typography>
        : mine.map((r) => (
          <Box key={r.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 1, borderBottom: `1px solid ${neutral[100]}` }}>
            <Building2 size={17} color="#1557D6" />
            <Typography sx={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{r.company_name}</Typography>
            <Typography variant="body2" sx={{ color: neutral[600] }}>{r.level}</Typography>
            {r.active === false && <StatusChip status="Inactive" size="sm" />}
          </Box>
        ))}
      <Button component={Link} href="/admin/access" variant="outlined" startIcon={<Building2 size={16} />} sx={{ mt: 2, bgcolor: '#fff', color: '#1557D6' }}>Manage company access</Button>
    </Box>
  );
}

/** Add (row = {}) or edit (row = user) an admin user. */
export default function UserDialog({ row, roles, me, isSuper, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(row.id);
  const self = editing && row.id === me?.id;
  const [v, setV] = useState({
    name: row.name || '', email: row.email || '', mobile: String(row.mobile || '').replace(/^\+\d+\s*/, ''), designation: row.designation || '', active: row.id ? row.active : true,
    role: row.role ? String(row.role) : '', password: '', confirm: '', force_password_change: row.id ? Boolean(row.force_password_change) : true, two_factor: Boolean(row.two_factor), expiry_on: Boolean(row.login_expiry), login_expiry: row.login_expiry || '',
  });
  const [cc, setCc] = useState(() => (/^\+\d+/.test(row.mobile || '') ? row.mobile.match(/^\+\d+/)[0] : '+91'));
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const applied = useRef(false);
  // New users start from the defaults configured under Settings > User & Access Defaults.
  useEffect(() => {
    if (editing || applied.current || !roles.length) return undefined;
    applied.current = true;
    api.get('/config/user-defaults').then((d) => {
      if (!d) return;
      setV((s) => ({
        ...s,
        role: !s.role && d.default_role && roles.some((r) => r.active && String(r.id) === String(d.default_role)) ? String(d.default_role) : s.role,
        two_factor: s.two_factor || Boolean(d.default_2fa),
        force_password_change: d.force_password_change !== undefined ? Boolean(d.force_password_change) : s.force_password_change,
        ...(Number(d.default_login_expiry_days) > 0 && !s.expiry_on ? { expiry_on: true, login_expiry: localDate(new Date(Date.now() + Number(d.default_login_expiry_days) * 86400e3)) } : {}),
      }));
    }).catch(() => {});
    return undefined;
  }, [editing, roles]);
  const [tab, setTab] = useState('perms'); const [reset, setReset] = useState(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const role = roles.find((r) => String(r.id) === v.role);
  const designations = row.designation && !DESIGNATIONS.includes(row.designation) ? [row.designation, ...DESIGNATIONS] : DESIGNATIONS;

  const save = async () => {
    const er = {};
    if (!v.name.trim()) er.name = 'Name is required';
    if (!/^\S+@\S+\.\S+$/.test(v.email)) er.email = 'Enter a valid email';
    if (!v.mobile.trim()) er.mobile = 'Mobile number is required';
    if (!v.role) er.role = 'Choose a role';
    if (!editing && v.password.length < 8) er.password = 'Use at least 8 characters';
    if (!editing && v.password !== v.confirm) er.confirm = 'Passwords do not match';
    if (v.expiry_on && !v.login_expiry) er.login_expiry = 'Pick a date';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = { name: v.name.trim(), email: v.email.trim(), mobile: `${cc} ${v.mobile.trim()}`, designation: v.designation, force_password_change: v.force_password_change, two_factor: v.two_factor, login_expiry: v.expiry_on ? v.login_expiry : '' };
      if (!self) { body.active = v.active; body.role = Number(v.role); }
      if (editing) await api.patch(`/admin-users/${row.id}`, body); else await api.post('/admin-users', { ...body, password: v.password });
      toast.success(editing ? 'User updated' : 'User created'); onSaved();
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); setBusy(false); }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="lg" slotProps={{ paper: { sx: { borderRadius: '16px' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
        <Box sx={{ width: 46, height: 46, borderRadius: '50%', bgcolor: '#DCEAFD', color: '#1557D6', display: 'grid', placeItems: 'center' }}>{editing ? <User size={22} /> : <UserPlus size={22} />}</Box>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 600, lineHeight: 1.2 }}>{editing ? 'Edit Admin User' : 'Add New Admin User'}</Typography>
          <Typography variant="body2" sx={{ color: neutral[600], fontWeight: 400 }}>{editing ? 'Update user details, role, permissions and access settings.' : 'Create a new administrator user and assign role with permissions.'}</Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close" disabled={busy}><X size={20} /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ bgcolor: '#F7F9FD', pt: '16px !important' }}>
        {editing && (
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', p: 2, mb: 2, bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '12px' }}>
            <InitialsAvatar name={row.name} size={60} />
            <Box sx={{ flex: 1, minWidth: 220 }}>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}><Typography sx={{ fontWeight: 600, fontSize: 15.5 }}>{row.name}</Typography><RoleTag name={row.role_name} /><StatusChip status={row.active ? 'Active' : 'Inactive'} /></Box>
              <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mt: 0.5, fontSize: 12.5, color: neutral[700] }}>
                <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}><Mail size={15} />{row.email}</Box>
                <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}><Phone size={15} />{row.mobile || '—'}</Box>
              </Box>
            </Box>
            <Box sx={{ fontSize: 12.5, color: neutral[700] }}>
              <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}><CalendarDays size={15} />Created: {fmtDateTime(row.created_at)}</Box>
              <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', mt: 0.5 }}><Clock size={15} />Last Login: {row.last_login ? fmtDateTime(row.last_login) : 'Never'}</Box>
            </Box>
          </Box>
        )}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1.15fr 1fr' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Section icon={User} title="Basic Information">
              <Box sx={{ display: 'grid', gap: 2 }}>
                <Field name="name" label="Full Name" required value={v.name} onChange={set} errors={errors} />
                <Field name="email" label="Email Address" type="email" required value={v.email} onChange={set} errors={errors} />
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <Field name="mobile" label="Mobile Number" required value={v.mobile} onChange={set} errors={errors} placeholder="98765 43210"
                    slotProps={{ input: { startAdornment: <InputAdornment position="start"><Box component="select" aria-label="Country code" value={cc} onChange={(e) => setCc(e.target.value)} sx={{ border: 0, bgcolor: 'transparent', fontSize: 13, fontFamily: 'inherit', outline: 'none' }}>{['+91', '+1', '+44', '+971', '+65'].map((c) => <option key={c} value={c}>{c}</option>)}</Box></InputAdornment> } }} />
                  <Field name="designation" label="Designation" select value={v.designation} onChange={set} errors={errors} slotProps={{ select: { displayEmpty: true } }}>
                    <MenuItem value="">Select designation</MenuItem>
                    {designations.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                  </Field>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>Status</Typography>
                  <Switch checked={v.active} disabled={self} onChange={(e) => set('active', e.target.checked)} slotProps={{ input: { 'aria-label': 'Active' } }} />
                  <Typography sx={{ fontSize: 13 }}>{v.active ? 'Active (User can log in)' : 'Inactive (User cannot log in)'}</Typography>
                </Box>
              </Box>
            </Section>
            <Section icon={Lock} title="Security & Access">
              <Box sx={{ display: 'grid', gap: 2 }}>
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-end' }}>
                  <Box sx={{ flex: 1 }}>
                    <Field name="role" label="Assign Role" select required value={v.role} onChange={set} errors={errors} disabled={self} helper={self ? 'You cannot change your own role.' : undefined} slotProps={{ select: { displayEmpty: true } }}>
                      <MenuItem value="" disabled>Select role</MenuItem>
                      {roles.filter((r) => r.active || String(r.id) === v.role).map((r) => <MenuItem key={r.id} value={String(r.id)}>{r.name}</MenuItem>)}
                    </Field>
                  </Box>
                  <Button component={Link} href="/admin/roles" variant="outlined" startIcon={<ShieldCheck size={15} />} sx={{ bgcolor: '#fff', color: '#1557D6', mb: errors.role ? 3 : 0, whiteSpace: 'nowrap' }}>Manage Roles</Button>
                </Box>
                {!editing ? (
                  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                    <PasswordField name="password" label="Password" value={v.password} onChange={set} errors={errors} />
                    <PasswordField name="confirm" label="Confirm Password" value={v.confirm} onChange={set} errors={errors} />
                  </Box>
                ) : isSuper && (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>Change Password</Typography>
                    <Button variant="outlined" startIcon={<KeyRound size={15} />} onClick={() => setReset(true)} sx={{ bgcolor: '#fff', color: '#1557D6' }}>Reset Password</Button>
                  </Box>
                )}
                <Box>
                  <FormControlLabel sx={{ display: 'flex' }} label="Force password change on first login" control={<Checkbox size="small" checked={v.force_password_change} onChange={(e) => set('force_password_change', e.target.checked)} />} />
                  <FormControlLabel sx={{ display: 'flex' }} label="Enable Two-Factor Authentication (2FA)" control={<Checkbox size="small" checked={v.two_factor} onChange={(e) => set('two_factor', e.target.checked)} />} />
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                    <FormControlLabel label="Set login expiry date" control={<Checkbox size="small" checked={v.expiry_on} onChange={(e) => set('expiry_on', e.target.checked)} />} />
                    <TextField size="small" type="date" disabled={!v.expiry_on} value={v.login_expiry} onChange={(e) => set('login_expiry', e.target.value)} error={Boolean(errors.login_expiry)} helperText={errors.login_expiry} slotProps={{ htmlInput: { 'aria-label': 'Login expiry date' } }} />
                  </Box>
                </Box>
              </Box>
            </Section>
          </Box>
          <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#fff' }}>
            {editing ? (
              <>
                <TabPills tabs={[{ key: 'perms', label: 'Role & Permissions', icon: ShieldCheck }, { key: 'company', label: 'Company Access', icon: Building2 }]} value={tab} onChange={setTab} sx={{ mb: 2 }} />
                {tab === 'perms' ? <PermissionPreview role={role} /> : <CompanyAccessTab userId={row.id} />}
              </>
            ) : (
              <>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}><ShieldCheck size={19} color="#1557D6" /><Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>Role & Permissions</Typography></Box>
                <PermissionPreview role={role} />
              </>
            )}
          </Box>
        </Box>
        {editing && (
          <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#fff', mt: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}><Clock size={19} color="#1557D6" /><Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>Activity Summary</Typography></Box>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
              {[[Users, String(row.total_logins ?? 0), 'Total Logins'], [CheckCircle2, row.last_login ? fmtDateTime(row.last_login) : 'Never', 'Last Login'], [CalendarDays, fmtDate(row.created_at), 'User Created']].map(([Icon, val, label]) => (
                <Box key={label} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', p: 1.25, border: `1px solid ${neutral[100]}`, borderRadius: '10px' }}>
                  <Icon size={22} color="#1557D6" /><Box><Typography sx={{ fontWeight: 600, fontSize: 13 }}>{val}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{label}</Typography></Box>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={busy} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>
        <Button variant="contained" startIcon={<Save size={16} />} onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? 'Update User' : 'Create User'}</Button>
      </DialogActions>
      {reset && <ResetPasswordDialog user={row} onClose={() => setReset(false)} />}
    </Dialog>
  );
}
