'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';

/**
 * A settings document served at /config/<name>. `value` is the working copy you edit;
 * `save()` PUTs it, `reset()` re-loads what is stored on the server.
 */
export function useConfig(name) {
  const [value, setValue] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const v = await api.get(`/config/${name}`); setValue(v); setSaved(v); setError(''); } catch (e) { setError(getErrorMessage(e)); }
  }, [name]);
  useEffect(() => { load(); }, [load]);
  const set = useCallback((key, val) => setValue((s) => ({ ...s, [key]: val })), []);
  const save = useCallback(async () => { setBusy(true); try { const v = await api.put(`/config/${name}`, value); setValue(v); setSaved(v); return v; } finally { setBusy(false); } }, [name, value]);
  return { value, set, setValue, save, reset: () => setValue(saved), reload: load, error, loading: value === null && !error, busy, dirty: JSON.stringify(value) !== JSON.stringify(saved) };
}
