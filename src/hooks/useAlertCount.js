'use client';
import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import { collectNotifications, needsAttention } from '@/lib/alerts';
import { useAuth } from '@/contexts/AuthContext';

/** Fired by the Notifications screens after read / archive / create so the badge updates at once. */
export const NOTIFICATIONS_CHANGED = 'notifications:changed';

/** Number of unread, non-archived Action Required / Warning notifications (shown on the bell and the Notifications menu item). */
export function useAlertCount() {
  const { can } = useAuth();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!can('notifications')) return undefined;
    let stop = false;
    const load = async () => {
      try {
        const [subscriptions, licences, invoices, usage, payments, manual] = await Promise.all(['/subscriptions', '/licences', '/invoices', '/usage', '/payments', '/store/notifications'].map((p) => api.get(p).catch(() => [])));
        const [settings, state] = await Promise.all(['/config/notification-settings', '/config/notification-state'].map((p) => api.get(p).catch(() => null)));
        if (!stop) setCount(collectNotifications({ subscriptions, licences, invoices, usage, payments, manual, settings, state }).filter(needsAttention).length);
      } catch { /* no count shown */ }
    };
    load(); const t = setInterval(load, 120000);
    window.addEventListener(NOTIFICATIONS_CHANGED, load);
    return () => { stop = true; clearInterval(t); window.removeEventListener(NOTIFICATIONS_CHANGED, load); };
  }, [can]);
  return count;
}
