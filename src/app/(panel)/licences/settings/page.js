'use client';
import { useEffect, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { Bell, FileText, Info, KeyRound, Layers, Mail, PauseCircle, RefreshCw, RotateCcw, Save, Settings, Shield, CalendarClock, Play } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge } from '@/components/ui/kit';
import { useConfig } from '@/hooks/useConfig';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';
import { DEFAULT_SETTINGS } from '../_lib';

const Tip = ({ text }) => <Tooltip title={text} arrow placement="top"><Box component="span" tabIndex={0} aria-label={text} sx={{ display: 'inline-flex', color: neutral[500], cursor: 'help' }}><Info size={15} /></Box></Tooltip>;
const Card = ({ icon, tone, title, desc, info, children }) => (
  <Panel padding={2} title={<Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}><IconBadge icon={icon} tone={tone} size={38} /><Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 600, fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>{title}{info && <Tip text={info} />}</Typography>{desc && <Typography sx={{ color: neutral[500], fontWeight: 400, fontSize: 12.5 }}>{desc}</Typography>}</Box></Box>}>
    <Box sx={{ display: 'grid', gap: 0.5 }}>{children}</Box>
  </Panel>
);
const Row = ({ label, tip, children }) => <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, minHeight: 34 }}><Typography sx={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 0.75 }}>{label}{tip && <Tip text={tip} />}</Typography><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{children}</Box></Box>;

const TEMPLATE_ICONS = { activation: Mail, assignment: Layers, renewal: Bell, expiry: CalendarClock, suspension: PauseCircle, reactivation: Play };

export default function LicenceSettingsPage() {
  const cfg = useConfig('licence-settings');
  const templates = useStore('licence-email-templates');
  const { can } = useAuth();
  const toast = useToast();
  const [tpl, setTpl] = useState(null);
  const [draft, setDraft] = useState({ subject: '', body: '' });
  const [tplBusy, setTplBusy] = useState(false);
  const canEdit = can('licences', 'edit');
  const v = cfg.value;
  useEffect(() => { if (!tpl && templates.rows.length) { setTpl(templates.rows[0].id); } }, [templates.rows, tpl]);
  const current = templates.rows.find((r) => r.id === tpl);
  useEffect(() => { if (current) setDraft({ subject: current.subject, body: current.body }); }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (cfg.error) return <ErrorState message={cfg.error} onRetry={cfg.reload} />;
  if (!v) return <PageHeader title="Licence Settings" description="Loading…" icon={Settings} />;
  const set = (k) => (val) => cfg.set(k, val);
  const num = (k) => (e) => cfg.set(k, e.target.value === '' ? '' : Number(e.target.value));
  const Sw = ({ k }) => <Switch size="small" checked={Boolean(v[k])} disabled={!canEdit} onChange={(e) => set(k)(e.target.checked)} />;
  const NumField = ({ k, unit, w = 90 }) => <><TextField size="small" type="number" value={v[k] ?? ''} onChange={num(k)} disabled={!canEdit} sx={{ width: w }} slotProps={{ htmlInput: { min: 0 } }} />{unit && <Typography variant="body2" sx={{ color: neutral[600] }}>{unit}</Typography>}</>;
  const Sel = ({ k, options, w = 150, suffix = '', prefix = '' }) => <TextField select size="small" value={v[k]} onChange={(e) => set(k)(isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value))} disabled={!canEdit} sx={{ width: w }}>{options.map((o) => <MenuItem key={o} value={o}>{prefix}{o}{suffix}</MenuItem>)}</TextField>;

  const save = async () => {
    if (!cfg.dirty) { toast.success('Settings are already saved; nothing has changed.'); return; }
    for (const k of ['default_activation_limit', 'default_max_users', 'default_max_projects', 'default_storage_gb']) if (!(Number(v[k]) >= 1)) { toast.error('Activation limit and default limits must be at least 1.'); return; }
    for (const k of ['key_validity_days', 'offline_grace_days', 'payment_grace_days']) if (!(Number(v[k]) >= 0)) { toast.error('Days must be 0 or more.'); return; }
    try {
      await cfg.save();
      // keep the platform-wide licence settings in step (needs the Settings permission, so it is optional)
      if (can('settings', 'edit')) await api.put('/settings', { licence: { default_activation_limit: Number(v.default_activation_limit), offline_grace_days: Number(v.offline_grace_days), allow_reactivation: Boolean(v.allow_reactivation), expiry_reminder_days: Number(v.expiry_reminder_days) } }).catch(() => {});
      toast.success('Licence settings saved');
    } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const saveTemplate = async () => {
    if (!draft.subject.trim() || !draft.body.trim()) { toast.error('Subject and message are required.'); return; }
    setTplBusy(true);
    try { await templates.update(tpl, { subject: draft.subject.trim(), body: draft.body }); toast.success('Template saved'); } catch (e) { toast.error(getErrorMessage(e)); } finally { setTplBusy(false); }
  };
  const dirtyTpl = current && (draft.subject !== current.subject || draft.body !== current.body);

  return (
    <>
      <PageHeader title="Licence Settings" description="Configure activation, validation, renewal, and general licence policies for your software." icon={Settings}
        actions={canEdit && <><Button variant="outlined" startIcon={<RotateCcw size={16} />} onClick={() => cfg.setValue({ ...v, ...DEFAULT_SETTINGS })} sx={{ bgcolor: '#fff', color: neutral[900] }}>Reset to Default</Button><Button variant="contained" startIcon={<Save size={16} />} onClick={save} disabled={cfg.busy}>{cfg.busy ? 'Saving…' : 'Save Settings'}</Button></>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, alignItems: 'start' }}>
        <Card icon={KeyRound} tone="blue" title="Activation Settings" info="Activation mode is the default for new keys: online keys must re-validate every interval, offline keys rely on the offline grace period instead. An unused key stops working after the validity period." desc="Configure how the software activation works.">
          <Row label="Activation Mode"><TextField select size="small" value={v.activation_mode || 'online'} onChange={(e) => set('activation_mode')(e.target.value)} disabled={!canEdit} sx={{ width: 250 }}><MenuItem value="online">Key Based (Self Activation)</MenuItem><MenuItem value="offline">Key Based (Offline, no re-validation)</MenuItem></TextField></Row>
          <Row label="Activation Key Validity">{NumField({ k: 'key_validity_days', unit: 'Days' })}</Row>
          <Row label="Max Activations per Licence">{NumField({ k: 'default_activation_limit' })}</Row>
          <Row label="Allow Re-activation">{Sw({ k: 'allow_reactivation' })}</Row>
        </Card>
        <Card icon={Shield} tone="blue" title="Validation & Security" info="Interval and grace period are sent to the client software when it validates. Binding options are the defaults on Generate Activation Key. Preventing key sharing blocks a second device once the key is activated." desc="Set validation rules to protect your licence.">
          <Row label="Licence Validation Interval">{Sel({ k: 'validation_interval', options: ['Daily', 'Weekly', 'Monthly'] })}</Row>
          <Row label="Offline Grace Period">{NumField({ k: 'offline_grace_days', unit: 'Days' })}</Row>
          <Row label="Bind with Company ID">{Sw({ k: 'bind_company_id' })}</Row>
          <Row label="Bind with Domain (Optional)">{Sw({ k: 'bind_domain' })}</Row>
          <Row label="Bind with IP Address (Optional)">{Sw({ k: 'bind_ip' })}</Row>
          <Row label="Prevent Key Sharing (Multi Device)">{Sw({ k: 'prevent_key_sharing' })}</Row>
        </Card>
        <Card icon={RefreshCw} tone="blue" title="Renewal Settings" info="The reminder window also decides when a subscription shows as Expiring. With auto-expire off, a licence keeps working after its end date." desc="Manage renewal behaviour and reminders.">
          <Row label="Renewal Reminder">{Sw({ k: 'renewal_reminder' })}</Row>
          <Row label="Send Reminder Before Expiry">{Sel({ k: 'expiry_reminder_days', options: [7, 15, 30, 45, 60], suffix: ' Days' })}</Row>
          <Row label="Reminder Frequency">{Sel({ k: 'reminder_frequency_days', options: [1, 3, 7], prefix: 'Every ', suffix: ' Days' })}</Row>
          <Row label="Auto-expire After End Date">{Sw({ k: 'auto_expire_after_end' })}</Row>
          <Row label="Allow Plan Upgrade / Downgrade">{Sw({ k: 'allow_plan_change' })}</Row>
        </Card>
        <Card icon={PauseCircle} tone="amber" title="Suspension Policy" desc="Configure licence suspension rules.">
          <Row label="Allow Manual Suspension">{Sw({ k: 'allow_manual_suspension' })}</Row>
          <Row label="Auto Suspension On">{Sel({ k: 'auto_suspend_on', options: ['Never', 'Payment Overdue'], w: 170 })}</Row>
          <Row label="Grace Period for Payment">{NumField({ k: 'payment_grace_days', unit: 'Days' })}</Row>
          <Row label="Notify Company on Suspension">{Sw({ k: 'notify_on_suspension' })}</Row>
        </Card>
        <Card icon={Layers} tone="purple" title="Access & Usage Limits" info="Defaults apply when a plan has no limit of its own." desc="Define default limits for new subscriptions.">
          <Row label="Default Max Users">{NumField({ k: 'default_max_users', w: 110 })}</Row>
          <Row label="Default Max Projects">{NumField({ k: 'default_max_projects', w: 110 })}</Row>
          <Row label="Default Storage Limit">{NumField({ k: 'default_storage_gb', unit: 'GB', w: 110 })}</Row>
          <Row label="Enforce Plan Limits">{Sw({ k: 'enforce_plan_limits' })}</Row>
        </Card>
        <Card icon={Mail} tone="blue" title="Email & Notification" desc="Configure system emails and notifications.">
          {[['email_activation_key', 'Send Activation Key Email'], ['email_assignment', 'Send Subscription Assignment Email'], ['email_renewal_reminder', 'Send Renewal Reminder Email'], ['email_expiry', 'Send Expiry Notification Email'], ['email_suspension', 'Send Suspension / Reactivation Email']].map(([k, l]) => <Row key={k} label={l}>{Sw({ k })}</Row>)}
        </Card>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1.6fr 1fr' }, mt: 2, alignItems: 'start' }}>
        <Card icon={FileText} tone="blue" title="Licence Email Templates" desc="Manage email templates sent to companies.">
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {templates.rows.map((r) => { const I = TEMPLATE_ICONS[r.key] || Mail; const on = r.id === tpl; return (
              <Box key={r.id} role="button" tabIndex={0} onClick={() => setTpl(r.id)} onKeyDown={(e) => e.key === 'Enter' && setTpl(r.id)} sx={{ flex: '1 1 110px', textAlign: 'center', py: 1.25, px: 1, borderRadius: '10px', cursor: 'pointer', fontSize: 12.5, fontWeight: 500, border: `1px solid ${on ? '#1557D6' : neutral[100]}`, bgcolor: on ? '#EAF1FE' : '#fff', color: on ? '#1557D6' : neutral[800] }}><I size={20} /><Box>{r.name}</Box></Box>
            ); })}
          </Box>
          {current && (
            <>
              <TextField size="small" fullWidth label="Subject" value={draft.subject} onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))} disabled={!canEdit} />
              <TextField size="small" fullWidth multiline minRows={7} label="Message" value={draft.body} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} disabled={!canEdit} helperText="Placeholders: {{company}} {{contact}} {{plan}} {{key}} {{start}} {{expiry}}" />
              {canEdit && <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}><Button variant="contained" onClick={saveTemplate} disabled={!dirtyTpl || tplBusy}>Save Template</Button></Box>}
            </>
          )}
        </Card>
        <Card icon={Settings} tone="blue" title="Other Settings" info="The expiry warning option is sent to the client software when it validates.">
          {[['allow_company_view', 'Allow Company to View Subscription Details in Their Panel'], ['show_expiry_warning', 'Show Licence Expiry Warning in Software (Client Side)'], ['usage_alerts', 'Enable Usage Alerts (When 80% Limit Reached)']].map(([k, l]) => <FormControlLabel key={k} control={<Checkbox checked={Boolean(v[k])} disabled={!canEdit} onChange={(e) => set(k)(e.target.checked)} />} label={<Typography variant="body2">{l}</Typography>} />)}
        </Card>
      </Box>
    </>
  );
}
