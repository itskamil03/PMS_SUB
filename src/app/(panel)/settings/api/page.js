'use client';
import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Switch, Typography } from '@mui/material';
import { Ban, Code2, Plus, Send, Trash2 } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { InfoNote, SaveBar, Tag, ToggleRow } from '@/components/ui/kit';
import { CopyKey } from '@/components/common';
import { Field, Grid } from '@/components/Form';
import DataTable from '@/components/DataTable';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { useConfig } from '@/hooks/useConfig';
import { useStore } from '@/hooks/useStore';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const SCOPES = ['companies:read', 'companies:write', 'licences:read', 'licences:write', 'subscriptions:read', 'invoices:read', 'usage:read'];
const EVENTS = ['licence.activated', 'licence.suspended', 'subscription.renewed', 'subscription.expired', 'invoice.created', 'payment.received'];

function Checks({ options, value, onChange, error }) {
  const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        {options.map((o) => <FormControlLabel key={o} control={<Checkbox size="small" checked={value.includes(o)} onChange={() => toggle(o)} />} label={<Typography sx={{ fontSize: 13 }}>{o}</Typography>} />)}
      </Box>
      {error && <Typography variant="caption" color="error">{error}</Typography>}
    </Box>
  );
}

/** Shows a secret exactly once, right after it is created. */
function OnceDialog({ shown, onClose }) {
  return (
    <Dialog open={Boolean(shown)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{shown?.title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: neutral[600], mb: 1.5 }}>Copy it now. For security it is <b>not stored in full</b> and cannot be shown again; afterwards only the prefix and last 4 characters are listed.</Typography>
        {shown && <CopyKey value={shown.secret} />}
      </DialogContent>
      <DialogActions><Button variant="contained" onClick={onClose}>I have copied it</Button></DialogActions>
    </Dialog>
  );
}

function KeyDialog({ open, onClose, onCreated }) {
  const toast = useToast();
  const [name, setName] = useState(''); const [scopes, setScopes] = useState([]); const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErrors({});
    try { const r = await api.post('/api-keys', { name, scopes }); setName(''); setScopes([]); onCreated(r); } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Create API key</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <Field name="name" label="Key name" required value={name} onChange={(_, v) => setName(v)} errors={errors} placeholder="e.g. Billing sync" />
          <Box><Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Scopes <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography><Checks options={SCOPES} value={scopes} onChange={setScopes} error={errors.scopes?.[0]} /></Box>
        </Box>
      </DialogContent>
      <DialogActions><Button onClick={onClose} color="inherit">Cancel</Button><Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Creating…' : 'Create key'}</Button></DialogActions>
    </Dialog>
  );
}

function HookDialog({ open, onClose, onCreated }) {
  const toast = useToast();
  const [url, setUrl] = useState(''); const [events, setEvents] = useState([]); const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErrors({});
    try { const r = await api.post('/webhooks', { url, events, enabled: true }); setUrl(''); setEvents([]); onCreated(r); } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add webhook</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <Field name="url" label="Endpoint URL" required value={url} onChange={(_, v) => setUrl(v)} errors={errors} placeholder="https://example.com/webhooks/panel" />
          <Box><Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Events <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography><Checks options={EVENTS} value={events} onChange={setEvents} error={errors.events?.[0]} /></Box>
        </Box>
      </DialogContent>
      <DialogActions><Button onClick={onClose} color="inherit">Cancel</Button><Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Adding…' : 'Add webhook'}</Button></DialogActions>
    </Dialog>
  );
}

export default function ApiSettingsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const keys = useStore('api-keys');
  const hooks = useStore('webhooks');
  const cfg = useConfig('api-settings');
  const [keyOpen, setKeyOpen] = useState(false); const [hookOpen, setHookOpen] = useState(false);
  const [shown, setShown] = useState(null); const [saving, setSaving] = useState(false); const [origins, setOrigins] = useState(null);
  const canEdit = can('settings', 'edit'); const canManage = can('settings', 'manage');
  const guard = async (fn) => { try { await fn(); } catch (e) { toast.error(getErrorMessage(e)); } };

  const revoke = async (k) => {
    if (!(await confirm({ title: 'Revoke this key?', message: `"${k.name}" will stop working immediately. This cannot be undone.`, confirmLabel: 'Revoke', danger: true }))) return;
    guard(async () => { await api.post(`/api-keys/${k.id}/revoke`); await keys.reload(); toast.success('Key revoked'); });
  };
  const removeHook = async (h) => {
    if (!(await confirm({ title: 'Delete this webhook?', message: h.url, confirmLabel: 'Delete', danger: true }))) return;
    guard(async () => { await hooks.remove(h.id); toast.success('Webhook deleted'); });
  };
  const testHook = (h) => guard(async () => { const r = await api.post(`/webhooks/${h.id}/test`); await hooks.reload(); toast.success(r.message); });
  const toggleHook = (h, enabled) => guard(async () => { await hooks.update(h.id, { enabled }); });
  const saveCfg = async () => {
    setSaving(true);
    try {
      const list = (origins ?? (cfg.value.cors_origins || []).join('\n')).split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
      const bad = list.find((o) => !/^https?:\/\/[^\s/]+$/i.test(o) && o !== '*');
      if (bad) { toast.error(`"${bad}" is not a valid origin. Use https://example.com (no path).`); return; }
      await api.put('/config/api-settings', { ...cfg.value, cors_origins: list });
      await cfg.reload(); setOrigins(null); toast.success('API settings saved');
    } catch (e) { toast.error(getErrorMessage(e)); } finally { setSaving(false); }
  };

  if (cfg.error) return <ErrorState message={cfg.error} onRetry={cfg.reload} />;
  const v = cfg.value || {};
  const keyCols = [
    { key: 'name', header: 'Name', render: (r) => <Typography sx={{ fontWeight: 500, fontSize: 13.5 }}>{r.name}</Typography> },
    { key: 'prefix', header: 'Key', render: (r) => <Box component="code" sx={{ fontSize: 12.5 }}>{r.prefix}…{r.last4}</Box> },
    { key: 'scopes', header: 'Scopes', render: (r) => <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.scopes.map((s) => <Tag key={s} tone="blue">{s}</Tag>)}</Box> },
    { key: 'created_at', header: 'Created', render: (r) => fmtDateTime(r.created_at) },
    { key: 'last_used_at', header: 'Last used', render: (r) => (r.last_used_at ? fmtDateTime(r.last_used_at) : 'Never') },
    { key: 'revoked', header: 'Status', render: (r) => <Tag tone={r.revoked ? 'red' : 'green'}>{r.revoked ? 'Revoked' : 'Active'}</Tag> },
    { key: 'actions', header: '', align: 'right', render: (r) => canManage && !r.revoked && <Button size="small" color="error" startIcon={<Ban size={15} />} onClick={() => revoke(r)}>Revoke</Button> },
  ];
  const hookCols = [
    { key: 'url', header: 'Endpoint', render: (r) => <Typography sx={{ fontWeight: 500, fontSize: 13.5, wordBreak: 'break-all' }}>{r.url}</Typography> },
    { key: 'events', header: 'Events', render: (r) => <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.events.map((e) => <Tag key={e} tone="purple">{e}</Tag>)}</Box> },
    { key: 'secret_last4', header: 'Secret', render: (r) => <Box component="code" sx={{ fontSize: 12.5 }}>whsec_…{r.secret_last4}</Box> },
    { key: 'last_delivery_at', header: 'Last delivery', render: (r) => (r.last_delivery_at ? `${fmtDateTime(r.last_delivery_at)} · ${r.last_status}` : 'Never') },
    { key: 'enabled', header: 'Enabled', render: (r) => <Switch size="small" checked={r.enabled} disabled={!canEdit} onChange={(e) => toggleHook(r, e.target.checked)} slotProps={{ input: { 'aria-label': `Enable ${r.url}` } }} /> },
    { key: 'actions', header: '', align: 'right', render: (r) => (
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
        {canEdit && <Button size="small" startIcon={<Send size={15} />} onClick={() => testHook(r)}>Test (simulated)</Button>}
        {canManage && <IconButton size="small" aria-label="Delete webhook" onClick={() => removeHook(r)}><Trash2 size={16} /></IconButton>}
      </Box>
    ) },
  ];

  return (
    <>
      <PageHeader title="API & Developer Settings" description="Manage API keys, webhooks, rate limits and allowed origins for developers." icon={Code2} />
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <Panel title="API keys" description="Keys let other systems call the panel API. The full key is shown only once, when it is created."
          actions={canManage && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => setKeyOpen(true)}>Create key</Button>}>
          <DataTable columns={keyCols} rows={keys.rows} loading={keys.loading} error={keys.error} onRetry={keys.reload} pageSize={5} emptyTitle="No API keys yet" emptyDescription={canManage ? 'Create a key to give another system access.' : undefined} />
        </Panel>

        <Panel title="Webhooks" description="Get an HTTPS call when something happens in the panel."
          actions={canManage && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => setHookOpen(true)}>Add webhook</Button>}>
          <DataTable columns={hookCols} rows={hooks.rows} loading={hooks.loading} error={hooks.error} onRetry={hooks.reload} pageSize={5} emptyTitle="No webhooks yet" />
        </Panel>

        <Panel title="Rate limit & CORS" description="Limits applied to API requests and the browser origins allowed to call the API.">
          {!cfg.value ? 'Loading…' : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <ToggleRow compact title="Rate limiting" description="Reject requests above the limit with HTTP 429." checked={v.rate_limit_enabled} onChange={(x) => cfg.set('rate_limit_enabled', x)} disabled={!canEdit} />
              <Grid cols={2}>
                <Field name="rate_limit_per_minute" label="Requests per minute (per key)" type="number" value={v.rate_limit_per_minute} onChange={(k, x) => cfg.set(k, x === '' ? '' : Number(x))} disabled={!canEdit || !v.rate_limit_enabled} slotProps={{ htmlInput: { min: 1 } }} />
                <Field name="burst_limit" label="Burst allowance" type="number" value={v.burst_limit} onChange={(k, x) => cfg.set(k, x === '' ? '' : Number(x))} disabled={!canEdit || !v.rate_limit_enabled} slotProps={{ htmlInput: { min: 0 } }} />
              </Grid>
              <Field name="cors_origins" label="Allowed CORS origins (one per line)" multiline rows={3} value={origins ?? (v.cors_origins || []).join('\n')} onChange={(_, x) => setOrigins(x)} disabled={!canEdit} helper="Example: https://app.example.com. Leave empty to allow no browser origins." />
              <ToggleRow compact title="Require HTTPS" description="Reject API calls made over plain HTTP." checked={v.require_https} onChange={(x) => cfg.set('require_https', x)} disabled={!canEdit} />
              {canEdit && <SaveBar sx={{ mt: 0 }} onSave={saveCfg} busy={saving} />}
            </Box>
          )}
        </Panel>
        <InfoNote icon={Code2} title="Demo notes">API keys and webhooks are stored by the demo API as described above. The demo does not authenticate requests with these keys, enforce the rate limit or send real webhook deliveries; &quot;Test (simulated)&quot; only records a simulated delivery.</InfoNote>
      </Box>
      <KeyDialog open={keyOpen} onClose={() => setKeyOpen(false)} onCreated={(r) => { setKeyOpen(false); setShown({ title: `API key "${r.name}" created`, secret: r.key }); keys.reload(); }} />
      <HookDialog open={hookOpen} onClose={() => setHookOpen(false)} onCreated={(r) => { setHookOpen(false); setShown({ title: 'Webhook signing secret', secret: r.secret }); hooks.reload(); }} />
      <OnceDialog shown={shown} onClose={() => setShown(null)} />
    </>
  );
}
