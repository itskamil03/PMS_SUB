'use client';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Switch, Typography } from '@mui/material';
import { CreditCard, FileText, HardDrive, Mail, MessageSquare, PlugZap, Save } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, InfoNote, Tag } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';

/** What each integration needs. Secret fields are write-only: the server keeps the last 4 characters and a configured flag. */
const DEFS = {
  payment: { icon: CreditCard, tone: 'purple', description: 'Collect online payments for invoices.', fields: [{ key: 'provider', label: 'Provider', options: ['Razorpay', 'Cashfree', 'PayU', 'Stripe'] }, { key: 'key_id', label: 'Key ID', required: true }], secrets: [{ key: 'key_secret', label: 'Key secret', required: true }, { key: 'webhook_secret', label: 'Webhook secret' }] },
  email: { icon: Mail, tone: 'blue', description: 'Send licence keys, invoices and reminders by email.', fields: [{ key: 'host', label: 'SMTP host', required: true }, { key: 'port', label: 'Port', required: true }, { key: 'username', label: 'Username' }, { key: 'from_email', label: 'From address', required: true }, { key: 'encryption', label: 'Encryption', options: ['TLS', 'SSL', 'None'] }], secrets: [{ key: 'password', label: 'Password', required: true }] },
  sms: { icon: MessageSquare, tone: 'green', description: 'Send SMS alerts for expiry and payment reminders.', fields: [{ key: 'provider', label: 'Provider', options: ['MSG91', 'Twilio', 'TextLocal'] }, { key: 'sender_id', label: 'Sender ID', required: true }], secrets: [{ key: 'api_key', label: 'API key', required: true }] },
  storage: { icon: HardDrive, tone: 'amber', description: 'Where invoices, exports and uploaded files are kept.', fields: [{ key: 'provider', label: 'Provider', options: ['Local disk', 'Amazon S3', 'Azure Blob', 'Google Cloud Storage'] }, { key: 'bucket', label: 'Bucket / folder', required: true }, { key: 'region', label: 'Region' }], secrets: [{ key: 'secret_key', label: 'Secret access key' }] },
  einvoice: { icon: FileText, tone: 'red', description: 'Generate GST e-invoices for your invoices.', fields: [{ key: 'gstin', label: 'GSTIN', required: true }, { key: 'username', label: 'API username', required: true }], secrets: [{ key: 'password', label: 'API password', required: true }] },
};

function IntegrationCard({ item, canEdit, onSaved }) {
  const def = DEFS[item.name];
  const toast = useToast();
  const [enabled, setEnabled] = useState(item.enabled);
  const [config, setConfig] = useState(item.config);
  const [secrets, setSecrets] = useState({}); // typed replacements; empty = keep what is stored
  const [cleared, setCleared] = useState({});
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState({});

  const save = async () => {
    setBusy('save'); setErrors({});
    const payload = {};
    for (const s of def.secrets) { if (cleared[s.key]) payload[s.key] = null; else if (secrets[s.key]) payload[s.key] = secrets[s.key]; }
    try {
      const saved = await api.put(`/integrations/${item.name}`, { enabled, config, secrets: payload });
      setSecrets({}); setCleared({}); toast.success(`${saved.label} settings saved`); onSaved();
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(''); }
  };
  const test = async () => {
    setBusy('test');
    try { const r = await api.post(`/integrations/${item.name}/test`); (r.ok ? toast.success : toast.error)(r.message); onSaved(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(''); }
  };
  const dirty = enabled !== item.enabled || JSON.stringify(config) !== JSON.stringify(item.config) || Object.values(secrets).some(Boolean) || Object.values(cleared).some(Boolean);

  return (
    <Panel padding={2.5} title={(
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <IconBadge icon={def.icon} tone={def.tone} size={44} />
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{item.label}<Tag tone={item.configured ? (item.enabled ? 'green' : 'blue') : 'amber'}>{item.configured ? (item.enabled ? 'Enabled' : 'Configured, off') : 'Needs setup'}</Tag></Box>
          <Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{def.description}</Typography>
        </Box>
      </Box>
    )} actions={<Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Typography variant="body2" sx={{ color: neutral[600] }}>Enable</Typography><Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!canEdit} slotProps={{ input: { 'aria-label': `Enable ${item.label}` } }} /></Box>}>
      <Grid cols={3}>
        {def.fields.map((f) => (
          <Field key={f.key} name={f.key} label={f.label} required={f.required} value={config[f.key] ?? ''} disabled={!canEdit} errors={errors}
            onChange={(k, v) => setConfig((c) => ({ ...c, [k]: v }))} select={Boolean(f.options)}
            slotProps={f.options ? { select: { native: true } } : undefined}>
            {f.options && [<option key="" value="">Select…</option>, ...f.options.map((o) => <option key={o} value={o}>{o}</option>)]}
          </Field>
        ))}
        {def.secrets.map((s) => {
          const st = item.secrets[s.key];
          return (
            <Field key={s.key} name={s.key} label={s.label} required={s.required} type="password" autoComplete="new-password" disabled={!canEdit || cleared[s.key]}
              value={secrets[s.key] || ''} onChange={(k, v) => setSecrets((x) => ({ ...x, [k]: v }))}
              placeholder={cleared[s.key] ? 'Will be removed on save' : st.configured && !cleared[s.key] ? `•••• •••• ${st.last4}` : 'Not set'}
              helper={st.configured ? (cleared[s.key] ? 'Removed when you save.' : 'Saved. Leave blank to keep it, or type a new value to replace it.') : 'Stored masked: only the last 4 characters are kept.'} />
          );
        })}
      </Grid>
      {canEdit && def.secrets.some((s) => item.secrets[s.key].configured) && (
        <Box sx={{ mt: 1, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          {def.secrets.filter((s) => item.secrets[s.key].configured).map((s) => (
            <Button key={s.key} size="small" color="inherit" onClick={() => setCleared((c) => ({ ...c, [s.key]: !c[s.key] }))} sx={{ color: cleared[s.key] ? '#1557D6' : neutral[600] }}>{cleared[s.key] ? `Keep ${s.label}` : `Remove ${s.label}`}</Button>
          ))}
        </Box>
      )}
      <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Button variant="outlined" startIcon={<PlugZap size={16} />} onClick={test} disabled={!canEdit || busy === 'test' || dirty} sx={{ bgcolor: '#fff', color: neutral[900] }}>{busy === 'test' ? 'Testing…' : 'Test connection (simulated)'}</Button>
        {canEdit && <Button variant="contained" startIcon={<Save size={16} />} onClick={save} disabled={busy === 'save' || !dirty}>{busy === 'save' ? 'Saving…' : 'Save'}</Button>}
        <Box sx={{ ml: 'auto', textAlign: 'right' }}>
          {item.last_tested_at
            ? <><Tag tone={item.last_test_status === 'Success' ? 'green' : 'red'}>{item.last_test_status}</Tag><Typography variant="body2" sx={{ color: neutral[500], mt: 0.5 }}>Last tested {fmtDateTime(item.last_tested_at)}</Typography></>
            : <Typography variant="body2" sx={{ color: neutral[500] }}>Never tested</Typography>}
        </Box>
      </Box>
      {item.last_test_message && <Typography variant="body2" sx={{ color: neutral[600], mt: 0.5 }}>{item.last_test_message}</Typography>}
      {dirty && canEdit && <Typography variant="caption" sx={{ color: neutral[500] }}>Save your changes to test them.</Typography>}
    </Panel>
  );
}

export default function IntegrationsPage() {
  const { can } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => { try { setItems(await api.get('/integrations')); setError(''); } catch (e) { setError(getErrorMessage(e)); } }, []);
  useEffect(() => { load(); }, [load]);
  if (error) return <ErrorState message={error} onRetry={load} />;
  return (
    <>
      <PageHeader title="Integrations" description="Connect payment, email, SMS, storage and e-invoicing services to the Subscription Panel." icon={PlugZap} />
      <Box sx={{ mb: 2.5 }}>
        <InfoNote icon={PlugZap} title="Secrets are write-only">Passwords and API secrets are never shown again after saving: only the last 4 characters are kept. <b>Test connection is simulated in this demo</b>: it checks that the required settings are filled in and does not contact the provider.</InfoNote>
      </Box>
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        {!items ? <Panel>Loading…</Panel> : items.map((it) => <IntegrationCard key={`${it.name}-${it.last_tested_at}-${JSON.stringify(it.config)}-${it.enabled}-${JSON.stringify(it.secrets)}`} item={it} canEdit={can('settings', 'edit')} onSaved={load} />)}
      </Box>
    </>
  );
}
