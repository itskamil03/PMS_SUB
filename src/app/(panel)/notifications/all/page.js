'use client';
import { List } from 'lucide-react';
import { ErrorState, PageHeader } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import NotificationTable from '../NotificationTable';
import { useNotifications } from '../useNotifications';

export default function AllNotificationsPage() {
  const { can } = useAuth();
  const hub = useNotifications();
  return (
    <>
      <PageHeader title="All Notifications" description="Every notification in one list. Select several to mark them as read or archive them." icon={List} />
      {hub.error ? <ErrorState message={hub.error} onRetry={hub.reload} /> : <NotificationTable hub={hub} canEdit={can('notifications', 'edit')} pageSize={25} />}
    </>
  );
}
