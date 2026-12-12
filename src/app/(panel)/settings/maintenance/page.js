'use client';
import { useState } from 'react';
import { Box, Button, MenuItem, Typography } from '@mui/material';
import { CloudUpload, Database, Download, Eraser, Trash2, Wrench } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { InfoNote, SaveBar, Tag, ToggleRow } from '@/components/ui/kit';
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

const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);
const download = (name, data) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};
const num = (v) => (v === '' ? '' : Number(v));

export default function MaintenancePage() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const cfg = useConfig('maintenance-settings');
  const backups = useStore('backups');
  const [busy, setBusy] = useState('');
  const [days, setDays] = useState('');
  const canEdit = can('settings', 'edit'); const canManage = can('settings', 'manage');

  const run = async (key, fn) => { setBusy(key); try { await fn(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(''); } };
  const save = () => run('save', async () => { await cfg.save(); toast.success('Maintenance settings saved'); });
  const backupNow = () => run('backup', async () => { const b = await api.post('/settings/backup'); await backups.reload(); toast.success(`Backup ${b.name} created (${size(b.size_bytes)})`); });
  const downloadBackup = (row) => run(`dl${row.id}`, async () => { download(`${row.name}.json`, await api.get('/settings/export', { backup: row.id })); toast.success('Backup downloaded'); });
  const exportNow = () => run('export', async () => { download(`export-${new Date().toISOString().slice(0, 10)}.json`, await api.get('/settings/export')); toast.success('Export downloaded (no passwords or secrets)'); });
  const cleanLogs = async () => {
    const n = Math.floor(Number(days || cfg.value.log_retention_days));
    if (!(n >= 1)) { toast.error('Enter the number of days (1 or more).'); return; }
    if (!(await confirm({ title: 'Clear old activity logs?', message: `Activity log entries older than ${n} days will be permanently deleted.`, confirmLabel: 'Clear logs', danger: true }))) return;
    run('logs', async () => { const r = await api.post('/settings/cleanup', { action: 'logs', days: n }); toast.success(`${r.removed} log entr${r.removed === 1 ? 'y' : 'ies'} removed`); });
  };
  const cleanNotifications = async () => {
    if (!(await confirm({ title: 'Clear read notifications?', message: 'Manual notifications you have already read are deleted; read alerts are archived.', confirmLabel: 'Clear', danger: true }))) return;
    run('notif', async () => { const r = await api.post('/settings/cleanup', { action: 'notifications_read' }); toast.success(`${r.removed} deleted, ${r.archived} archived`); });
  };

  if (cfg.error) return <ErrorState message={cfg.error} onRetry={cfg.reload} />;
  const v = cfg.value || {};
  const set = (k) => (name, val) => cfg.set(name, k === 'num' ? num(val) : val);
  const text = set('text'); const number = set('num');

  const columns = [
    { key: 'name', header: 'Backup', render: (r) => <Typography sx={{ fontWeight: 500, fontSize: 13.5 }}>{r.name}</Typography> },
    { key: 'created_at', header: 'Created', render: (r) => fmtDateTime(r.created_at) },
    { key: 'kind', header: 'Type' },
    { key: 'size_bytes', header: 'Size', render: (r) => size(r.size_bytes) },
    { key: 'records', header: 'Contents', render: (r) => `${r.records?.companies ?? 0} companies, ${r.records?.licences ?? 0} licences, ${r.records?.invoices ?? 0} invoices` },
    { key: 'created_by', header: 'By' },
    { key: 'status', header: 'Status', render: (r) => <Tag tone="green">{r.status}</Tag> },
    { key: 'actions', header: 'Download', align: 'right', render: (r) => canManage && <Button size="small" startIcon={<Download size={15} />} disabled={busy === `dl${r.id}`} onClick={() => downloadBackup(r)}>JSON</Button> },
  ];

  return (
    <>
      <PageHeader title="Data & Maintenance" description="Manage data backup, retention, cleanup and system maintenance schedules." icon={Database}
        actions={canManage && <Button variant="contained" startIcon={<CloudUpload size={16} />} onClick={backupNow} disabled={busy === 'backup'}>{busy === 'backup' ? 'Backing up…' : 'Backup Now'}</Button>} />
      {!cfg.value ? <Panel>Loading…</Panel> : (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Panel title="Backup schedule & retention" description="How often a backup should run and how many to keep.">
            <ToggleRow compact title="Scheduled backups" description="Saves the schedule below. The demo API does not run scheduled jobs on its own: use Backup Now to create one." checked={v.backup_enabled} onChange={(x) => cfg.set('backup_enabled', x)} disabled={!canEdit} />
            <Grid cols={3} sx={{ mt: 1.5 }}>
              <Field select name="backup_frequency" label="Frequency" value={v.backup_frequency} onChange={text} disabled={!canEdit}>{['Daily', 'Weekly', 'Monthly'].map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}</Field>
              <Field name="backup_time" label="Time of day" type="time" value={v.backup_time} onChange={text} disabled={!canEdit} />
              <Field name="backup_retention_count" label="Backups to keep" type="number" value={v.backup_retention_count} onChange={number} disabled={!canEdit} helper="Older backups are removed automatically when a new one is created." slotProps={{ htmlInput: { min: 1 } }} />
            </Grid>
          </Panel>

          <Panel title="Backup history" description="Each backup is a JSON copy of the panel data without passwords or secrets (licence keys are masked)."
            actions={canManage && <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportNow} disabled={busy === 'export'} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export current data</Button>}>
            <DataTable columns={columns} rows={backups.rows} loading={backups.loading} error={backups.error} onRetry={backups.reload} pageSize={5} emptyTitle="No backups yet" emptyDescription="Use Backup Now to create the first one." />
          </Panel>

          <Panel title="Data retention" description="How long history is kept. Used by the cleanup actions below.">
            <Grid cols={2}>
              <Field name="log_retention_days" label="Keep activity logs for (days)" type="number" value={v.log_retention_days} onChange={number} disabled={!canEdit} slotProps={{ htmlInput: { min: 1 } }} />
              <Field name="notification_retention_days" label="Keep notifications for (days)" type="number" value={v.notification_retention_days} onChange={number} disabled={!canEdit} slotProps={{ htmlInput: { min: 1 } }} />
            </Grid>
          </Panel>

          {canManage && (
            <Panel title="Cleanup actions" description="These delete data immediately and are written to the activity log.">
              <Box sx={{ display: 'grid', gap: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.5, flexWrap: 'wrap' }}>
                  <Box sx={{ width: 240 }}><Field name="days" label="Clear activity logs older than (days)" type="number" value={days === '' ? v.log_retention_days : days} onChange={(_, x) => setDays(x)} slotProps={{ htmlInput: { min: 1 } }} /></Box>
                  <Button variant="outlined" color="error" startIcon={<Trash2 size={16} />} onClick={cleanLogs} disabled={busy === 'logs'} sx={{ bgcolor: '#fff' }}>Clear old logs</Button>
                </Box>
                <Box><Button variant="outlined" color="error" startIcon={<Eraser size={16} />} onClick={cleanNotifications} disabled={busy === 'notif'} sx={{ bgcolor: '#fff' }}>Clear read notifications</Button></Box>
              </Box>
            </Panel>
          )}

          <Panel title="System maintenance" description="Planned maintenance window and maintenance mode.">
            <ToggleRow compact title="Maintenance mode" description="Stores the flag and the message below for the platform. The demo API does not block traffic itself." checked={v.maintenance_mode} onChange={(x) => cfg.set('maintenance_mode', x)} disabled={!canEdit} />
            <Grid cols={3} sx={{ mt: 1.5 }}>
              <Field select name="maintenance_day" label="Maintenance day" value={v.maintenance_day} onChange={text} disabled={!canEdit}>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}</Field>
              <Field name="maintenance_time" label="Start time" type="time" value={v.maintenance_time} onChange={text} disabled={!canEdit} />
              <Field name="maintenance_duration_minutes" label="Duration (minutes)" type="number" value={v.maintenance_duration_minutes} onChange={number} disabled={!canEdit} slotProps={{ htmlInput: { min: 5 } }} />
            </Grid>
            <Box sx={{ mt: 2 }}><Field name="maintenance_message" label="Message shown during maintenance" multiline rows={2} value={v.maintenance_message} onChange={text} disabled={!canEdit} /></Box>
          </Panel>

          {canEdit && <SaveBar sx={{ mt: 0 }} onReset={cfg.dirty ? cfg.reset : undefined} resetLabel="Discard changes" onSave={save} busy={busy === 'save' || cfg.busy} />}
          <InfoNote icon={Wrench} title="About backups">Backup size is the real size of the JSON data. Backups live in the demo server&apos;s memory and disappear when it restarts; download the ones you want to keep.</InfoNote>
        </Box>
      )}
    </>
  );
}
