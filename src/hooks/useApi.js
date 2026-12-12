'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';

/** Load a list/object from the API with loading + error + reload. */
export function useApi(path, params) {
  const key = JSON.stringify(params || {});
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true); setError(null);
    try { setData(await api.get(path, JSON.parse(key))); } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); }
  }, [path, key]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load, setData };
}
