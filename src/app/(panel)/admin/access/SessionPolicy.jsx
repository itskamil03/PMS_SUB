'use client';
import { useState } from 'react';
import { Box, Checkbox, FormControlLabel, InputAdornment, MenuItem, Radio, RadioGroup, Switch, TextField, Typography } from '@mui/material';
import { Info, KeyRound, Lock, Monitor, Users } from 'lucide-react';
import { Panel } from '@/components/ui';
import { InfoNote, SaveBar, ToggleRow } from '@/components/ui/kit';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';
import { SESSION_DEFAULTS } from './lib';

function Num({ label, value, onChange, unit, min = 1, max, width }) {
  return (
    <Box sx={{ width }}>
      <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>{label}</Typography>
      <TextField size="small" type="number" fullWidth value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        slotProps={{ htmlInput: { min, max, 'aria-label': label }, input: unit ? { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> } : undefined }} />
    </Box>
  );
}
const FACTORS = { minutes: 1, hours: 60, days: 1440 };
/** Duration stored in `base` units (minutes or hours); the dropdown only changes how it is shown. */
function Dur({ label, value, onChange, base = 'minutes', min = 1 }) {
  const units = base === 'hours' ? ['hours', 'days'] : ['minutes', 'hours', 'days'];
  const [unit, setUnit] = useState(base);
  const per = FACTORS[unit] / FACTORS[base];
  const shown = value === '' || value == null ? '' : Math.round((Number(value) / per) * 100) / 100;
  return (
    <Box>
      <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>{label}</Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <TextField size="small" type="number" fullWidth value={shown} onChange={(e) => onChange(e.target.value === '' ? '' : Math.max(min, Math.round(Number(e.target.value) * per)))} slotProps={{ htmlInput: { min: 1, 'aria-label': label } }} />
        <TextField select size="small" value={unit} onChange={(e) => setUnit(e.target.value)} sx={{ width: 118, flexShrink: 0 }} slotProps={{ htmlInput: { 'aria-label': `${label} unit` } }}>
          {units.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
        </TextField>
      </Box>
    </Box>
  );
}
const Head = ({ icon: Icon, title, subtitle, right }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, justifyContent: 'space-between' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Icon size={24} color="#1557D6" /><Box><div>{title}</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{subtitle}</Typography></Box></Box>
    {right}
  </Box>
);

export default function SessionPolicy({ cfg }) {
  const toast = useToast(); const { can } = useAuth(); const v = cfg.value; const set = cfg.set;
  const check = (k, label) => <FormControlLabel control={<Checkbox size="small" checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} />} label={label} sx={{ display: 'flex' }} />;
  const save = async () => {
    if (Number(v.min_length) < 6) { toast.error('Minimum password length must be at least 6.'); return; }
    if (!(Number(v.inactivity_minutes) > 0) || !(Number(v.absolute_hours) > 0) || !(Number(v.max_attempts) > 0) || !(Number(v.lock_minutes) > 0)) { toast.error('Timeouts and attempt limits must be greater than zero.'); return; }
    try { await cfg.save(); toast.success('Login & session policy saved'); } catch (e) { toast.error(getErrorMessage(e)); }
  };

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.15fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Head icon={KeyRound} title="Password Policy" subtitle="Define password strength and validity rules for all admin users." right={<FormControlLabel control={<Switch checked={Boolean(v.enforce_password_policy)} onChange={(e) => set('enforce_password_policy', e.target.checked)} />} label="Enforce Password Policy" labelPlacement="start" />} />}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
              <Num label="Minimum Password Length *" value={v.min_length} onChange={(x) => set('min_length', x)} unit="characters" min={6} max={64} />
              <Num label="Password Validity (Expire In)" value={v.expiry_days} onChange={(x) => set('expiry_days', x)} unit="days" min={0} />
              <Num label="Warn Before Expiry" value={v.password_warning_days} onChange={(x) => set('password_warning_days', x)} unit="days" min={0} />
            </Box>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mt: 2 }}>
              <Box>
                <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Require the following in password</Typography>
                {check('require_uppercase', 'At least one uppercase letter (A – Z)')}{check('require_lowercase', 'At least one lowercase letter (a – z)')}
                {check('require_number', 'At least one number (0 – 9)')}{check('require_special', 'At least one special character (e.g. !@#$%)')}
              </Box>
              <Box sx={{ pt: 3.25 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                  {check('prevent_reuse', 'Prevent use of last')}
                  <TextField size="small" type="number" value={v.reuse_count ?? ''} onChange={(e) => set('reuse_count', Number(e.target.value))} disabled={!v.prevent_reuse} sx={{ width: 76 }} slotProps={{ htmlInput: { min: 1, max: 24, 'aria-label': 'Passwords to remember' } }} />
                  <Typography variant="body2">passwords</Typography>
                </Box>
                {check('force_change_first_login', 'Force password change on first login')}{check('disallow_weak', 'Disallow common or weak passwords')}
              </Box>
            </Box>
          </Panel>
          <Panel title={<Head icon={Lock} title="Login Attempt Policy" subtitle="Configure failed login attempt limits and account lockout rules." right={<FormControlLabel control={<Switch checked={Boolean(v.enable_attempt_policy)} onChange={(e) => set('enable_attempt_policy', e.target.checked)} />} label="Enable Login Attempt Policy" labelPlacement="start" />} />}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, alignItems: 'end' }}>
              <Num label="Maximum Failed Login Attempts *" value={v.max_attempts} onChange={(x) => set('max_attempts', x)} min={1} max={20} />
              <Dur label="Lock Account For *" value={v.lock_minutes} onChange={(x) => set('lock_minutes', x)} base="minutes" />
              <Box><Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>Notification on Lockout</Typography>{check('notify_on_lockout', 'Notify user via email')}</Box>
            </Box>
          </Panel>
        </Box>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Head icon={Monitor} title="Session Policy" subtitle="Manage user session duration and behaviour." />}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr', mb: 1.5 }}>
              <Dur label="Session Timeout (Inactivity) *" value={v.inactivity_minutes} onChange={(x) => set('inactivity_minutes', x)} base="minutes" />
              <Dur label="Absolute Session Duration *" value={v.absolute_hours} onChange={(x) => set('absolute_hours', x)} base="hours" />
            </Box>
            <ToggleRow compact title="Auto logout on browser close" checked={v.logout_on_close} onChange={(x) => set('logout_on_close', x)} />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flex: 1 }}><ToggleRow compact title="Show session expiry warning" checked={v.expiry_warning} onChange={(x) => set('expiry_warning', x)} /></Box>
              <TextField select size="small" value={v.warning_minutes ?? 5} onChange={(e) => set('warning_minutes', Number(e.target.value))} disabled={!v.expiry_warning} sx={{ width: 84 }} slotProps={{ htmlInput: { 'aria-label': 'Warning minutes' } }}>{[1, 2, 5, 10, 15].map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}</TextField>
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>minutes before</Typography>
            </Box>
            <ToggleRow compact title="Invalidate all sessions on password change" checked={v.invalidate_on_password_change} onChange={(x) => set('invalidate_on_password_change', x)} />
            <ToggleRow compact title="Invalidate all sessions on role/permission change" checked={v.invalidate_on_role_change} onChange={(x) => set('invalidate_on_role_change', x)} />
          </Panel>
          <Panel title={<Head icon={Users} title="Concurrent Login Policy" subtitle="Control how many active sessions a user can have." />}>
            <RadioGroup value={v.concurrent} onChange={(e) => set('concurrent', e.target.value)}>
              <FormControlLabel value="single" control={<Radio size="small" />} label={<Box><div>Allow only one active session per user</div><Typography variant="caption" sx={{ color: neutral[500] }}>(New login will end the previous session)</Typography></Box>} />
              <FormControlLabel value="multiple" control={<Radio size="small" />} label={<Box><div>Allow multiple sessions</div><Typography variant="caption" sx={{ color: neutral[500] }}>(User can be logged in from multiple devices)</Typography></Box>} />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FormControlLabel value="limited" control={<Radio size="small" />} label="Allow up to" sx={{ mr: 0 }} />
                <TextField size="small" type="number" value={v.max_sessions ?? ''} onChange={(e) => set('max_sessions', Number(e.target.value))} disabled={v.concurrent !== 'limited'} sx={{ width: 84 }} slotProps={{ htmlInput: { min: 1, max: 20, 'aria-label': 'Concurrent sessions' } }} />
                <Typography variant="body2">concurrent sessions</Typography>
              </Box>
            </RadioGroup>
          </Panel>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', mt: 2 }}>
        <Box sx={{ flex: '1 1 420px' }}>
          <InfoNote icon={Info} title="Policy Notes">
            These settings apply to all admin users of the Subscription Panel and take effect for new logins. Enforced by the server: password length and character rules, expiry and forced change, failed-login lockout, inactivity and absolute timeouts, and concurrent-session limits. Not enforced: logout on browser close and the session expiry warning pop-up.
          </InfoNote>
        </Box>
        {can('admin', 'edit') && <SaveBar sx={{ mt: 0 }} onReset={() => cfg.setValue({ ...cfg.value, ...SESSION_DEFAULTS })} onSave={save} busy={cfg.busy} saveLabel="Save Policy" />}
      </Box>
    </>
  );
}
