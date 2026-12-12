'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Box, MenuItem, Skeleton, Typography } from '@mui/material';
import { Clock, KeyRound, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, InfoNote, SaveBar, ToggleRow } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useApi } from '@/hooks/useApi';
import { useConfig } from '@/hooks/useConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';

const FACTORY = { default_role: 3, force_password_change: true, default_2fa: false, default_login_expiry_days: 0, invite_enabled: true, invite_expiry_hours: 72, invite_subject: 'You have been invited to the Venturing Digitally panel', invite_message: 'Hello {{name}},\n\nYou have been invited to join the Subscription Panel. Use the link below to set your password. The link expires in {{expiry_hours}} hours.\n\n{{invite_link}}', deactivate_after_days: 0 };

const Head = ({ icon, title, description }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
    <IconBadge icon={icon} size={38} />
    <Box><Typography component="div" sx={{ fontSize: 15, fontWeight: 600 }}>{title}</Typography>{description && <Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{description}</Typography>}</Box>
  </Box>
);

function PolicySummary() {
  const { value, error } = useConfig('session-policy');
  if (error) return <Typography variant="body2" sx={{ color: neutral[500] }}>The current password policy is managed under Admin &amp; Access.</Typography>;
  if (!value) return <Skeleton height={60} />;
  const rules = value.enforce_password_policy === false ? ['Password policy is switched off'] : [
    `At least ${value.min_length} characters`, value.require_uppercase && 'an uppercase letter', value.require_lowercase && 'a lowercase letter', value.require_number && 'a number', value.require_special && 'a special character',
    value.expiry_days ? `expires every ${value.expiry_days} days` : 'never expires',
  ].filter(Boolean);
  return <Typography variant="body2" sx={{ color: neutral[700] }}>{rules.join(' · ')}</Typography>;
}

export default function DefaultsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const edit = can('settings', 'edit') && can('admin', 'edit');
  const cfg = useConfig('user-defaults');
  const roles = useApi('/roles');
  const [errors, setErrors] = useState({});
  const head = <PageHeader title="User & Access Defaults" description="Defaults applied when new admin users are created and invited." />;
  if (cfg.error) return <>{head}<ErrorState message={cfg.error} onRetry={cfg.reload} /></>;
  if (!cfg.value || roles.loading) return <>{head}<Skeleton height={420} /></>;

  const v = cfg.value;
  const set = (k, val) => { cfg.set(k, val); setErrors((e) => ({ ...e, [k]: undefined })); };
  const num = (k) => (_, x) => set(k, x === '' ? '' : Number(x));
  const active = (roles.data || []).filter((r) => r.active);

  const save = async () => {
    const e = {};
    if (v.default_role && !active.some((r) => String(r.id) === String(v.default_role))) e.default_role = 'Choose an active role.';
    if (v.invite_enabled) {
      if (!(Number(v.invite_expiry_hours) >= 1 && Number(v.invite_expiry_hours) <= 720)) e.invite_expiry_hours = 'Enter 1 to 720 hours.';
      if (!v.invite_subject?.trim()) e.invite_subject = 'Enter a subject.';
      if (!v.invite_message?.trim()) e.invite_message = 'Enter the invitation message.';
    }
    for (const k of ['default_login_expiry_days', 'deactivate_after_days']) if (!(Number(v[k]) >= 0 && Number(v[k]) <= 3650)) e[k] = 'Enter 0 to 3650 days (0 = off).';
    setErrors(e);
    if (Object.keys(e).length) { toast.error('Please fix the highlighted fields.'); return; }
    try { await cfg.save(); toast.success('Defaults saved'); } catch (x) { toast.error(getErrorMessage(x)); }
  };

  return (
    <>
      {head}
      {!edit && <Box sx={{ mb: 2 }}><InfoNote icon={ShieldCheck} title="View only">Changing these defaults needs edit access to both Settings and Admin &amp; Access.</InfoNote></Box>}
      <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
          <Panel title={<Head icon={UserPlus} title="New Admin Users" description="Pre-filled in the Add Admin User dialog." />}>
            <Grid cols={1}>
              <Field name="default_role" label="Default role" select value={v.default_role ? String(v.default_role) : ''} onChange={(_, x) => set('default_role', x ? Number(x) : '')} errors={errors} slotProps={{ select: { displayEmpty: true } }} helper="The role pre-selected for a new admin. It can be changed per user.">
                <MenuItem value="">No default (choose each time)</MenuItem>
                {active.map((r) => <MenuItem key={r.id} value={String(r.id)}>{r.name}</MenuItem>)}
              </Field>
              <Field name="default_login_expiry_days" label="Login expiry for new users (days)" type="number" value={v.default_login_expiry_days} onChange={num('default_login_expiry_days')} errors={errors} helper="0 = no expiry. Otherwise the expiry date is pre-filled this many days from today." />
            </Grid>
          </Panel>

          <Panel title={<Head icon={KeyRound} title="Password & Two-Factor" description="Starting choices for new users." />}>
            <ToggleRow compact title="Require password change on first login" description="Ticked by default in the Add Admin User dialog." checked={v.force_password_change} onChange={(x) => set('force_password_change', x)} />
            <ToggleRow compact title="Require two-factor authentication (2FA)" description="New users start with 2FA enabled." checked={v.default_2fa} onChange={(x) => set('default_2fa', x)} />
            <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', bgcolor: '#F7FAFE', border: `1px solid ${neutral[100]}` }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 600, mb: 0.5 }}>Password policy for new users (read only)</Typography>
              <PolicySummary />
              <Typography variant="body2" sx={{ mt: 0.75 }}>Change the rules under <Link href="/admin/access?tab=session">Access Control</Link>.</Typography>
            </Box>
          </Panel>

          <Panel title={<Head icon={Mail} title="User Invitations" description="E-mail invitation wording and how long the link works." />}>
            <ToggleRow compact title="Send invitation e-mails" description="When off, an admin sets the initial password directly." checked={v.invite_enabled} onChange={(x) => set('invite_enabled', x)} />
            {v.invite_enabled && (
              <Grid cols={1} sx={{ mt: 1.5 }}>
                <Field name="invite_expiry_hours" label="Invitation link expires after (hours)" type="number" value={v.invite_expiry_hours} onChange={num('invite_expiry_hours')} errors={errors} />
                <Field name="invite_subject" label="Subject" value={v.invite_subject} onChange={set} errors={errors} />
                <Field name="invite_message" label="Message" multiline rows={6} value={v.invite_message} onChange={set} errors={errors} helper="Placeholders: {{name}} {{expiry_hours}} {{invite_link}}" />
              </Grid>
            )}
            <Typography variant="body2" sx={{ color: neutral[500], mt: 1.5 }}>These wordings are stored for the invitation flow; the demo panel does not send real e-mail.</Typography>
          </Panel>

          <Panel title={<Head icon={Clock} title="Inactivity" description="Defaults for dormant accounts." />}>
            <Grid cols={1}>
              <Field name="deactivate_after_days" label="Deactivate accounts after no login for (days)" type="number" value={v.deactivate_after_days} onChange={num('deactivate_after_days')} errors={errors} helper="0 = never. Stored for the backend job that disables dormant accounts." />
            </Grid>
            <Typography variant="body2" sx={{ color: neutral[600], mt: 1.5 }}>Session idle time-out and automatic sign-out are set under <Link href="/admin/access?tab=session">Access Control</Link>.</Typography>
          </Panel>
        </Box>
      </fieldset>
      {edit && <SaveBar onReset={() => { cfg.setValue((x) => ({ ...x, ...FACTORY })); setErrors({}); toast.info('Reset to default. Click Save Settings to apply.'); }} onSave={save} busy={cfg.busy} />}
    </>
  );
}
