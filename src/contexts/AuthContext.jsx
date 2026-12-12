'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api, clearToken, getToken, setToken } from '@/api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) { setReady(true); return; }
    api.get('/auth/me').then(setUser).catch(() => clearToken()).finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    setToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  // An expired or forced password leaves a limited session: the only page that works is the 'Set a new password' screen on /login.
  useEffect(() => { if (ready && user?.must_change_password && pathname !== '/login') router.replace('/login'); }, [ready, user, pathname, router]);

  /** Change the signed-in user's password, then reload the profile so the limited-session flag and expiry date are current. */
  const changePassword = useCallback(async (current, next) => {
    await api.post('/auth/change-password', { current_password: current, password: next });
    const me = await api.get('/auth/me');
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    clearToken(); setUser(null); router.replace('/login');
  }, [router]);

  // The server enforces permissions; this only hides what the person can't use.
  const can = useCallback((module, action = 'view') => Boolean(user?.permissions?.[module]?.[action]), [user]);

  const value = useMemo(() => ({ user, ready, login, logout, can, changePassword }), [user, ready, login, logout, can, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
