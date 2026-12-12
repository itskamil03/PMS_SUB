'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { collectNotifications } from '@/lib/alerts';
import { NOTIFICATIONS_CHANGED } from '@/hooks/useAlertCount';
import { useToast } from '@/components/ui/feedback';

const SOURCES = ['/subscriptions', '/licences', '/invoices', '/usage', '/payments', '/store/notifications'];

/** Everything the notification screens need: the merged list plus read / archive / create helpers that persist. */
export function useNotifications() {
  const toast = useToast();
  const [raw, setRaw] = useState(null);
  const [error, setError] = useState('');
  const [state, setState] = useState({ read: {}, archived: {} });
  const [settings, setSettings] = useState(null);

  const load = useCallback(async () => {
    try {
      const [subscriptions, licences, invoices, usage, payments, manual] = await Promise.all(SOURCES.map((p) => api.get(p)));
      const [cfg, st] = await Promise.all([api.get('/config/notification-settings'), api.get('/config/notification-state')]);
      setRaw({ subscriptions, licences, invoices, usage, payments, manual }); setSettings(cfg); setState({ read: st.read || {}, archived: st.archived || {} }); setError('');
    } catch (e) { setError(getErrorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const items = useMemo(() => (raw ? collectNotifications({ ...raw, settings, state }) : []), [raw, settings, state]);
  const companies = useMemo(() => [...new Set(items.map((n) => n.company).filter(Boolean))].sort(), [items]);

  const tell = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  const saveState = async (next) => {
    const prev = state; setState(next);
    try { await api.put('/config/notification-state', next); tell(); return true; } catch (e) { setState(prev); toast.error(getErrorMessage(e)); return false; }
  };
  const flag = (key, ids, on) => {
    const map = { ...state[key] };
    ids.forEach((id) => { if (on) map[id] = true; else delete map[id]; });
    return saveState({ ...state, [key]: map });
  };
  const setRead = (ids, on = true) => flag('read', ids, on);
  const setArchived = (ids, on = true) => flag('archived', ids, on);
  const createManual = async (body) => { const r = await api.post('/store/notifications', body); await load(); tell(); return r; };
  const removeManual = async (manualId) => { await api.del(`/store/notifications/${manualId}`); await load(); tell(); };

  return { items, companies, loading: raw === null && !error, error, reload: load, setRead, setArchived, createManual, removeManual, settings };
}
