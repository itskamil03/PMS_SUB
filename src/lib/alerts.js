/**
 * Alerts are derived from live data, never stored, so they are always current.
 * Every alert has: id, level (error|warning|info, kept for older callers), type (Licence | Subscription | Payment | Usage | System),
 * status (Action Required | Warning | Informational | Reminder), title, text, href, company, at (ISO time the condition arose, or now).
 * Thresholds and on/off switches come from the `notification-settings` document when given.
 * Scheduled reminders (expiring subscriptions, due / overdue invoices, unused keys, summaries) are NOT derived here: the server's
 * scheduler (runSchedules) stores them in store/notifications with kind 'scheduled' and collectNotifications() lists them with the manual items.
 */
export const NOTIFICATION_TYPES = ['Licence', 'Subscription', 'Payment', 'Usage', 'System'];
export const NOTIFICATION_STATUSES = ['Action Required', 'Warning', 'Informational', 'Reminder'];

const LEVEL_OF = { 'Action Required': 'error', Warning: 'warning', Informational: 'info', Reminder: 'info', Sent: 'info' };
const dayStart = (d) => (String(d).length <= 10 ? `${d}T09:00:00` : d);

const DEFAULTS = {
  usage_thresholds: { first: { percent: 80, enabled: true }, second: { percent: 90, enabled: true }, limit: { percent: 100, enabled: true } },
  expiry_reminder_days: [30, 15, 7, 3, 1],
};

export function buildAlerts({ subscriptions = [], licences = [], invoices = [], usage = [], payments = [], settings = null }) {
  const st = settings || {};
  if (st.system_enabled === false) return [];
  const th = st.usage_thresholds || DEFAULTS.usage_thresholds;
  const maxDays = Math.max(0, ...((st.expiry_reminder_days?.length ? st.expiry_reminder_days : DEFAULTS.expiry_reminder_days).map(Number)));
  const now = new Date().toISOString();
  const out = [];
  const add = (a) => out.push({ ...a, level: LEVEL_OF[a.status], at: a.at || now });

  subscriptions.forEach((s) => {
    if ((s.status === 'Expiring' || s.status === 'Active') && s.days_left >= 0 && s.days_left <= maxDays) {
      add({ id: `exp-${s.id}`, type: 'Subscription', status: s.days_left <= 7 ? 'Action Required' : 'Reminder', title: s.days_left === 0 ? 'Subscription expires today' : `Subscription expiring in ${s.days_left} day${s.days_left === 1 ? '' : 's'}`, text: `${s.company_name} · ${s.plan_name} subscription will expire on ${s.end_date}.`, href: '/subscriptions/renewals', company: s.company_name });
    }
    if (s.status === 'Expired') add({ id: `expd-${s.id}`, type: 'Subscription', status: 'Action Required', title: 'Subscription expired', text: `${s.company_name} lost access on ${s.end_date}.`, href: '/subscriptions/renewals', company: s.company_name, at: dayStart(s.end_date) });
  });
  licences.forEach((l) => {
    if (l.status === 'Suspended' && st.alert_suspended_licences !== false) add({ id: `sus-${l.id}`, type: 'Licence', status: 'Action Required', title: 'Licence suspended', text: `${l.company_name}: ${l.suspended_reason || 'no reason recorded'}.`, href: '/licences?status=Suspended', company: l.company_name });
    if (l.status === 'Awaiting activation' && st.alert_awaiting_activation !== false) add({ id: `act-${l.id}`, type: 'Licence', status: 'Informational', title: 'Waiting for client to activate', text: `${l.company_name} has not entered the activation key yet.`, href: '/licences', company: l.company_name, at: l.emailed_at ? dayStart(l.emailed_at) : undefined });
    if (l.status === 'Expired') add({ id: `lexp-${l.id}`, type: 'Licence', status: 'Action Required', title: 'Licence expired', text: `${l.company_name} licence expired on ${l.end_date}.`, href: '/licences?status=Expired', company: l.company_name, at: dayStart(l.end_date) });
  });
  invoices.forEach((i) => {
    if (i.status === 'Overdue' && st.alert_overdue_invoices !== false) add({ id: `inv-${i.id}`, type: 'Payment', status: 'Action Required', title: `Invoice ${i.number} overdue`, text: `${i.company_name} owes ₹${Number(i.balance).toLocaleString('en-IN')}.`, href: '/billing/invoices', company: i.company_name, at: dayStart(i.due_date) });
  });
  if (st.alert_recent_payments !== false) {
    const cutoff = Date.now() - 30 * 86400e3;
    payments.forEach((p) => {
      if (p.status === 'Received' && new Date(dayStart(p.date)).getTime() >= cutoff) add({ id: `pay-${p.id}`, type: 'Payment', status: 'Informational', title: 'Payment Received', text: `Payment of ₹${Number(p.amount).toLocaleString('en-IN')} for invoice ${p.invoice_number} has been recorded.`, href: '/billing/payments', company: p.company_name, at: dayStart(p.date) });
    });
  }
  usage.forEach((u) => {
    [['users', u.users, u.max_users, 'users'], ['projects', u.projects, u.max_projects, 'projects'], ['storage', u.storage_gb, u.storage_limit_gb, 'GB storage']].forEach(([name, used, limit, unit]) => {
      if (!(limit > 0)) return;
      const p = (used / limit) * 100;
      const hit = [['limit', th.limit], ['second', th.second], ['first', th.first]].find(([, t]) => t?.enabled !== false && t?.percent && p >= Number(t.percent));
      if (!hit) return;
      const reached = hit[0] === 'limit';
      add({ id: `use-${u.company}-${name}-${hit[0]}`, type: 'Usage', status: reached ? 'Action Required' : 'Warning', title: reached ? 'Usage Limit Reached' : 'Usage Limit Alert', text: reached ? `${u.company_name} has reached its ${name} limit (${used} of ${limit} ${unit}).` : `${u.company_name} has used ${Math.round(p)}% of its ${name} limit (${used} of ${limit} ${unit}).`, href: '/usage', company: u.company_name });
    });
  });
  return out;
}

const KEEP = { licence: 'Licence', subscription: 'Subscription', payment: 'Payment', usage: 'Usage', system: 'System' };

/**
 * Live alerts + manual notifications (store/notifications), minus categories switched off, each with read / archived flags
 * from `state` ({read:{id:true}, archived:{id:true}}). Newest first.
 */
export function collectNotifications({ manual = [], state = null, settings = null, ...data }) {
  const off = new Set(Object.entries(settings?.types || {}).filter(([, t]) => t.enabled === false).map(([k]) => KEEP[k]));
  const read = state?.read || {}; const archived = state?.archived || {};
  // scheduled reminders (kind 'scheduled', created by the server's runSchedules) only show in-app when the in-app channel was selected
  const manualItems = manual.filter((m) => !m.channels || m.channels.includes('inapp')).map((m) => ({ id: `n-${m.id}`, manualId: m.id, manual: true, level: LEVEL_OF[m.status] || 'info', type: m.type, status: m.status, title: m.title, text: m.text, href: null, company: m.company || 'All Companies', at: m.created_at }));
  return [...buildAlerts({ ...data, settings }), ...manualItems]
    .filter((n) => !off.has(n.type))
    .map((n) => ({ ...n, read: Boolean(read[n.id]), archived: Boolean(archived[n.id]) }))
    .sort((a, b) => new Date(b.at) - new Date(a.at));
}

/** Items that still need someone's attention: unread, not archived, Action Required or Warning. */
export const needsAttention = (n) => !n.read && !n.archived && (n.status === 'Action Required' || n.status === 'Warning');
