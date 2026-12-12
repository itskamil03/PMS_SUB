'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';

/** A list served at /store/<name> with create / update / remove helpers. */
export function useStore(name, params) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const key = JSON.stringify(params || {});
  const load = useCallback(async () => {
    try { setRows(await api.get(`/store/${name}`, params)); setError(''); } catch (e) { setError(getErrorMessage(e)); }
  }, [name, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const create = async (body) => { const r = await api.post(`/store/${name}`, body); await load(); return r; };
  const update = async (id, body) => { const r = await api.patch(`/store/${name}/${id}`, body); await load(); return r; };
  const remove = async (id) => { await api.del(`/store/${name}/${id}`); await load(); };
  return { rows: rows || [], loading: rows === null && !error, error, reload: load, create, update, remove };
}
