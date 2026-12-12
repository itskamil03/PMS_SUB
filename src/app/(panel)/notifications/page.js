'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Box, Button, Switch, Typography } from '@mui/material';
import { AlertTriangle, Archive, Bell, CalendarClock, Check, CheckCircle2, Mail, OctagonAlert, Plus, Settings, Zap } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatCard } from '@/components/ui';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { NOTIFICATIONS_CHANGED } from '@/hooks/useAlertCount';
import { neutral } from '@/theme/tokens';
import NotificationTable, { TypeIcon } from './NotificationTable';
import NotificationDialog from './NotificationDialogs';
import { useNotifications } from './useNotifications';

const CATS = [['licence', 'Licence'], ['subscription', 'Subscription'], ['payment', 'Payment'], ['usage', 'Usage'], ['system', 'System']];

export default function NotificationsPage() {
  const { can } = useAuth(); const toast = useToast(); const confirm = useConfirm();
  const hub = useNotifications();
  const [dialog, setDialog] = useState(null);
  const canEdit = can('notifications', 'edit'); const canAdd = can('notifications', 'add');
  const live = hub.items.filter((n) => !n.archived);
  const n = (status) => live.filter((x) => x.status === status).length;

  if (hub.error) return <ErrorState message={hub.error} onRetry={hub.reload} />;

  const markAll = async () => {
    const ids = live.filter((x) => !x.read).map((x) => x.id);
    if (!ids.length) return toast.info('Everything is already marked as read.');
    if (await hub.setRead(ids, true)) toast.success(`${ids.length} marked as read`);
  };
  const archiveRead = async () => {
    const ids = live.filter((x) => x.read).map((x) => x.id);
    if (!ids.length) return toast.info('No read notifications to archive. Mark some as read first.');
    if (!(await confirm({ title: 'Archive notifications?', message: `${ids.length} read notification${ids.length === 1 ? '' : 's'} will move to the archive (filter Status: Archived).`, confirmLabel: 'Archive' }))) return;
    if (await hub.setArchived(ids, true)) toast.success(`${ids.length} archived`);
  };
  const toggle = async (key, on) => {
    try {
      await api.put('/config/notification-settings', { types: { ...hub.settings.types, [key]: { ...hub.settings.types[key], enabled: on } } });
      await hub.reload(); window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const qa = { justifyContent: 'flex-start', bgcolor: '#fff', color: neutral[900], borderColor: '#BBD0F5', fontWeight: 500, mb: 1.25, py: 1, '&:hover': { bgcolor: '#F3F7FE' } };

  return (
    <>
      <PageHeader title="Notifications Dashboard" description="View and manage all system notifications, alerts and reminders in one place." icon={Bell} />
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1fr) 320px' }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, mb: 2.5 }}>
            <StatCard label="Total Notifications" value={live.length} icon={Bell} tone="blue" loading={hub.loading} />
            <StatCard label="Action Required" value={n('Action Required')} icon={OctagonAlert} tone="red" loading={hub.loading} />
            <StatCard label="Informational" value={n('Informational')} icon={CheckCircle2} tone="green" loading={hub.loading} />
            <StatCard label="Warnings" value={n('Warning')} icon={AlertTriangle} tone="amber" loading={hub.loading} />
            <StatCard label="Reminders" value={n('Reminder')} icon={CalendarClock} tone="purple" loading={hub.loading} />
          </Box>
          <NotificationTable hub={hub} canEdit={canEdit} />
        </Box>
        <Box>
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Zap size={20} color="#1557D6" />Quick Actions</Box>} sx={{ mb: 2.5 }}>
            {canAdd && <Button fullWidth variant="outlined" startIcon={<Plus size={17} />} onClick={() => setDialog('create')} sx={qa}>Create Notification</Button>}
            {canAdd && <Button fullWidth variant="outlined" startIcon={<Mail size={17} />} onClick={() => setDialog('send')} sx={qa}>Send to Company</Button>}
            {canEdit && <Button fullWidth variant="outlined" startIcon={<Check size={17} />} onClick={markAll} sx={qa}>Mark All as Read</Button>}
            {canEdit && <Button fullWidth variant="outlined" startIcon={<Archive size={17} />} onClick={archiveRead} sx={{ ...qa, mb: 0 }}>Archive Notifications</Button>}
            {!canAdd && !canEdit && <Typography variant="body2" sx={{ color: neutral[500] }}>Your role can view notifications only.</Typography>}
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Settings size={20} color="#1557D6" />Notification Settings</Box>}>
            {hub.settings && CATS.map(([k, label]) => {
              const t = hub.settings.types[k];
              return (
                <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 1, borderBottom: `1px solid ${neutral[100]}` }}>
                  <TypeIcon type={label} size={32} />
                  <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{t.label}</Typography><Typography variant="body2" sx={{ color: neutral[600], fontSize: 12 }}>{t.short}</Typography></Box>
                  <Switch checked={t.enabled !== false} disabled={!canEdit} onChange={(e) => toggle(k, e.target.checked)} slotProps={{ input: { 'aria-label': t.label } }} />
                </Box>
              );
            })}
            <Button component={Link} href="/notifications/settings" fullWidth variant="outlined" startIcon={<Settings size={16} />} sx={{ mt: 2, bgcolor: '#fff', color: neutral[900] }}>Manage Notification Settings</Button>
          </Panel>
        </Box>
      </Box>
      {dialog && <NotificationDialog mode={dialog} hub={hub} onClose={() => setDialog(null)} />}
    </>
  );
}
