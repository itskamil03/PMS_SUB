'use client';
import { useMemo } from 'react';
import { useApi } from '@/hooks/useApi';
import { localDate } from '@/lib/format';

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
/** Download a CSV of exactly the rows shown in a table. */
export function downloadCsv(filename, header, lines) {
  const text = [header, ...lines].map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}

export const COLORS = ['#1557D6', '#12A150', '#E8A317', '#7C3AED', '#E5484D', '#0891B2', '#64748B'];
export const monthKey = (d) => String(d || '').slice(0, 7);
export const monthLabel = (k) => { if (!k) return ''; const [y, m] = k.split('-'); return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }); };
export const dayOf = (d) => String(d || '').slice(0, 10);

/** Every month key between two ISO dates (inclusive). Falls back to `fallback` when either bound is empty. */
export function monthRange(from, to, fallback = []) {
  if (!from || !to || from > to) return fallback;
  const out = []; let [y, m] = from.slice(0, 7).split('-').map(Number); const [ey, em] = to.slice(0, 7).split('-').map(Number);
  while ((y < ey || (y === ey && m <= em)) && out.length < 120) { out.push(`${y}-${String(m).padStart(2, '0')}`); m += 1; if (m > 12) { m = 1; y += 1; } }
  return out;
}
export const inRange = (d, from, to) => { const x = dayOf(d); if (!x) return !from && !to; return (!from || x >= from) && (!to || x <= to); };
export const lastMonthsRange = (n = 12) => { const d = new Date(); const to = localDate(d); d.setMonth(d.getMonth() - (n - 1)); d.setDate(1); return { from: localDate(d), to }; };
export const sum = (rows, f) => rows.reduce((a, r) => a + (Number(f(r)) || 0), 0);
export const countBy = (rows, f) => { const m = new Map(); for (const r of rows) { const k = f(r) || '—'; m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].map(([name, value]) => ({ name, value })); };

/** Price of a plan per month (Annual = /12, Quarterly = /3, Half-yearly = /6, Monthly = as is). */
export function monthlyPrice(plan) {
  if (!plan) return 0;
  const div = { Annual: 12, Yearly: 12, Quarterly: 3, 'Half-yearly': 6, 'Half Yearly': 6, Monthly: 1 }[plan.billing] || 12;
  return Number(plan.price || 0) / div;
}

const arr = (d) => (Array.isArray(d) ? d : d?.results || []);
/** Loads the lists the reports need. A list the role may not read is skipped (null path) and reported in `denied`. */
export function useReportData(names, can) {
  const need = { companies: 'companies', plans: 'subscriptions', subscriptions: 'subscriptions', licences: 'licences', events: 'licences', invoices: 'billing', payments: 'billing' };
  const path = { companies: '/companies', plans: '/plans', subscriptions: '/subscriptions', licences: '/licences', events: '/licence-events', invoices: '/invoices', payments: '/payments' };
  const q = {}; const denied = [];
  const c = (n) => { const ok = can(need[n], 'view'); if (!ok) denied.push(n); return ok && names.includes(n) ? path[n] : null; };
  q.companies = useApi(c('companies')); q.plans = useApi(c('plans')); q.subscriptions = useApi(c('subscriptions'));
  q.licences = useApi(c('licences')); q.events = useApi(c('events')); q.invoices = useApi(c('invoices')); q.payments = useApi(c('payments'));
  const active = names.filter((n) => !denied.includes(n));
  const loading = active.some((n) => q[n].loading);
  const error = active.map((n) => q[n].error).find(Boolean) || null;
  const reload = () => active.forEach((n) => q[n].reload());
  const data = useMemo(() => Object.fromEntries(Object.keys(q).map((n) => [n, arr(q[n].data)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    Object.keys(q).map((n) => q[n].data));
  return { data, loading, error, reload, denied: denied.filter((n) => names.includes(n)) };
}

export const daysPast = (iso) => Math.round((new Date(`${localDate()}T00:00:00`) - new Date(`${dayOf(iso)}T00:00:00`)) / 86400000);
export const STATUS_COLOR = { Active: '#12A150', Expiring: '#E8A317', Expired: '#E5484D', Suspended: '#7C3AED', Activated: '#12A150', 'Awaiting activation': '#1557D6' };
