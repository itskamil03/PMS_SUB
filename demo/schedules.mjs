/**
 * Notification scheduler rules (pure: no side effects, unit tested in tests/schedules.test.mjs).
 * buildScheduled() looks at live data + the `notification-settings` document and returns the notifications that
 * are due and not yet sent. The server (runSchedules in demo/server.mjs) stores them, logs the simulated e-mails
 * and remembers the dedupe keys so the same reminder is never created twice.
 *
 * What is enforced:
 *   - reminder rules (Schedule & Reminders tab): "Subscription Expiry", "Licence Expiry" (activation keys not used before they expire),
 *     "Payment Due / Pending" (also weekly overdue reminders). Days come from the rule's schedule text, limited to its "No. of reminders".
 *   - a reminder fires once per threshold: the nearest threshold that has been reached (30, 15, 7, 3, 1 ...).
 *   - master switch, per-type enabled/email/in-app, global channel switches, the template's channels, the notification matrix
 *     (type x recipient group x channel) and the recipient rules (a disabled group gets nothing).
 *   - Global schedule: allowed send days, send time, pause for expired/suspended companies, combine reminders per company.
 *   - Recurring schedules (Weekly Usage Summary ...) when their next run is due; "Send Daily Summary".
 * Not enforced: time zone (the server clock is used) and holidays (no holiday calendar exists).
 */
const DAY = 86400000;
const isoDay = (d) => d.toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const STEP = { Daily: 1, Weekly: 7, Monthly: 30 };
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export const GROUPS = { company_admin: 'Company Administrator', billing_contact: 'Billing Contact', licence_admin: 'Licence Administrator', usage_monitor: 'Usage Monitor', platform_admin: 'Platform Admin (Internal)' };
const TYPE_KEY = { Licence: 'licence', Subscription: 'subscription', Payment: 'payment', Usage: 'usage', System: 'system' };
const RANK = { 'Action Required': 3, Warning: 2, Reminder: 1, Informational: 0 };

/** "30, 15, 7, 3, 1 Days Before" -> [30,15,7,3,1]; "1 Day Before & On Day" -> [1,0]. */
export function parseReminderDays(schedule, count) {
  const s = String(schedule || '');
  if (!/day/i.test(s)) return [];
  const days = (s.match(/\d+/g) || []).map(Number);
  if (/on day/i.test(s)) days.push(0);
  const sorted = [...new Set(days)].sort((a, b) => b - a);
  return Number(count) > 0 ? sorted.slice(0, Number(count)) : sorted;
}
/** The nearest threshold already reached: with days [30,15,7] and 10 days left -> 15. null when none is reached yet. */
export const dueThreshold = (days, left) => { const hit = days.filter((d) => left <= d); return hit.length ? Math.min(...hit) : null; };

const render = (text, vars) => String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));

/** Is the global send window open (allowed days + send time)? */
export function inSendWindow(now, gs) {
  const g = gs || {}; const day = now.getDay();
  const days = g.send_days === 'Every day' ? [0, 1, 2, 3, 4, 5, 6] : g.send_days === 'Monday – Saturday' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  if (!days.includes(day)) return false;
  const m = /^(\d{1,2}):(\d{2})$/.exec(g.send_time || '');
  return !m || now.getHours() * 60 + now.getMinutes() >= Number(m[1]) * 60 + Number(m[2]);
}

/**
 * @param {object} a  { now: Date, settings, templates: [], db: {subscriptions, invoices, licences, usage}, helpers: {company, plan, invTotals, licCfg}, ledger: {key: iso}, force: boolean }
 * @returns {{ items: object[], schedules: object[]|null, blocked: string }}  schedules = updated recurring schedules (or null when unchanged)
 */
export function buildScheduled({ now, settings, templates = [], db, helpers, ledger = {}, force = false }) {
  const st = settings || {};
  const none = { items: [], schedules: null, blocked: '' };
  if (st.system_enabled === false) return { ...none, blocked: 'System notifications are switched off.' };
  if (!force && !inSendWindow(now, st.schedule)) return { ...none, blocked: 'Outside the allowed send days / send time.' };
  const today = isoDay(now); const gs = st.schedule || {};
  const rule = (event) => (st.reminder_rules || []).find((r) => r.event === event && r.enabled !== false);
  const tplOf = (r) => templates.find((t) => t.name === r?.template && t.enabled !== false);
  const latestSub = (cid) => db.subscriptions.filter((s) => s.company === cid).sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
  const paused = (cid) => {
    if (!gs.pause_expired) return false;
    const s = latestSub(cid); const l = db.licences.find((x) => x.company === cid);
    return Boolean(l?.suspended) || (s ? s.end_date < today : false);
  };
  const base = { support_email: st.support_email || '', support_phone: st.support_phone || '', app_url: st.app_url || '' };

  /** Work out channels / recipients for one notification type. */
  const route = (typeName, tpl, company, onlyGroups) => {
    const tk = TYPE_KEY[typeName]; const t = st.types?.[tk] || {};
    if (t.enabled === false) return null;
    const emailOn = st.email_enabled !== false && st.email_channel?.enabled !== false && t.email !== false && tpl?.email !== false;
    const inappOn = st.inapp_enabled !== false && st.inapp_channel?.enabled !== false && t.inapp !== false && tpl?.inapp !== false;
    const groups = []; const emails = new Set(); let email = false; let inapp = false;
    for (const [g, label] of Object.entries(GROUPS)) {
      if (onlyGroups && !onlyGroups.includes(g)) continue;
      if (g === 'company_admin' && st.include_company_admins === false) continue;
      const rr = (st.recipient_rules || []).find((r) => r.group === label);
      if (rr && rr.enabled === false) continue;
      const cell = st.matrix?.[tk]?.[g] || {};
      const e = emailOn && cell.email; const i = inappOn && cell.inapp;
      if (!e && !i) continue;
      groups.push(label); if (e) { email = true; const to = g === 'platform_admin' ? st.support_email : company?.email; if (to) emails.add(to); } if (i) inapp = true;
    }
    const channels = [email && 'email', inapp && 'inapp'].filter(Boolean);
    return channels.length ? { channels, groups, emails: [...emails] } : null;
  };

  const items = [];
  const push = (it) => { if (!it.keys.some((k) => ledger[k])) items.push(it); };
  const reminder = ({ key, type, status, company, ruleRow, vars, fallbackTitle, fallbackText }) => {
    const tpl = tplOf(ruleRow); const r = route(type, tpl, company);
    if (!r) return;
    const v = { company_name: company.name, plan_name: '', expiry_date: '', days_remaining: '', licence_key: '', invoice_number: '', amount: '', usage_percent: '', limit: '', ...base, ...vars };
    push({ keys: [key], type, status, companyId: company.id, companyName: company.name, title: tpl ? render(tpl.subject, v) : fallbackTitle, text: tpl ? render(tpl.body, v) : fallbackText, ...r });
  };

  // Subscription expiry
  const subRule = rule('Subscription Expiry'); const subDays = subRule ? parseReminderDays(subRule.schedule, subRule.count) : [];
  if (subDays.length) {
    for (const c of db.companies) {
      const s = latestSub(c.id); if (!s) continue;
      const left = diffDays(today, s.end_date); if (left < 0) continue;
      const d = dueThreshold(subDays, left); if (d === null) continue;
      reminder({ key: `sub:${s.id}:${s.end_date}:${d}`, type: 'Subscription', status: left <= 7 ? 'Action Required' : 'Reminder', company: c, ruleRow: subRule,
        vars: { plan_name: helpers.plan(s.plan)?.name || '', expiry_date: s.end_date, days_remaining: String(left) },
        fallbackTitle: `Subscription expiring in ${left} day${left === 1 ? '' : 's'}`, fallbackText: `${c.name}: the ${helpers.plan(s.plan)?.name || ''} subscription expires on ${s.end_date}.` });
    }
  }
  // Licence keys not used before they expire
  const licRule = rule('Licence Expiry'); const licDays = licRule ? parseReminderDays(licRule.schedule, licRule.count) : [];
  const validity = Number(helpers.licCfg().key_validity_days) || 0;
  if (licDays.length && validity > 0) {
    for (const l of db.licences) {
      if (l.activations > 0 || l.suspended) continue;
      const c = helpers.company(l.company); if (!c) continue;
      const issued = String(l.key_issued_at || l.created_at || '').slice(0, 10); if (!issued) continue;
      const ends = isoDay(new Date(Date.parse(`${issued}T00:00:00Z`) + validity * DAY)); const left = diffDays(today, ends);
      const vars = { licence_key: l.key, expiry_date: ends, days_remaining: String(Math.max(0, left)), plan_name: helpers.plan(latestSub(c.id)?.plan)?.name || '' };
      if (left < 0) reminder({ key: `lickey-expired:${l.id}:${ends}`, type: 'Licence', status: 'Action Required', company: c, ruleRow: null, vars, fallbackTitle: 'Activation key expired unused', fallbackText: `${c.name}: key ${l.key} was not activated within ${validity} days and has expired. Generate a new key.` });
      else { const d = dueThreshold(licDays, left); if (d !== null) reminder({ key: `lickey:${l.id}:${ends}:${d}`, type: 'Licence', status: left <= 7 ? 'Action Required' : 'Reminder', company: c, ruleRow: licRule, vars, fallbackTitle: `Activation key unused, expires in ${left} day${left === 1 ? '' : 's'}`, fallbackText: `${c.name}: key ${l.key} has not been activated and expires on ${ends}.` }); }
    }
  }
  // Invoices due soon and overdue
  const payRule = rule('Payment Due / Pending'); const payDays = payRule ? parseReminderDays(payRule.schedule, payRule.count) : [];
  if (payRule) {
    for (const inv of db.invoices) {
      const t = helpers.invTotals(inv); if (t.balance <= 0) continue;
      const c = helpers.company(inv.company); if (!c || paused(c.id)) continue;
      const left = diffDays(today, inv.due_date);
      const vars = { invoice_number: inv.number, amount: inr(t.balance), expiry_date: inv.due_date, days_remaining: String(Math.max(0, left)) };
      if (left < 0) { const wk = Math.floor(-left / 7); reminder({ key: `inv-overdue:${inv.id}:${wk}`, type: 'Payment', status: 'Action Required', company: c, ruleRow: payRule, vars, fallbackTitle: `Invoice ${inv.number} overdue`, fallbackText: `${c.name} owes ${inr(t.balance)} on ${inv.number} (due ${inv.due_date}).` }); }
      else { const d = dueThreshold(payDays, left); if (d !== null) reminder({ key: `inv-due:${inv.id}:${d}`, type: 'Payment', status: left <= 3 ? 'Action Required' : 'Reminder', company: c, ruleRow: payRule, vars, fallbackTitle: `Invoice ${inv.number} due in ${left} day${left === 1 ? '' : 's'}`, fallbackText: `${c.name}: ${inr(t.balance)} is due on ${inv.due_date} for ${inv.number}.` }); }
    }
  }

  // Combine reminders per company + type into one notification
  let out = items;
  if (gs.combine) {
    const groups = new Map();
    for (const it of items) { const k = `${it.companyId}|${it.type}`; groups.set(k, [...(groups.get(k) || []), it]); }
    out = [...groups.values()].map((g) => (g.length === 1 ? g[0] : { ...g[0], keys: g.flatMap((x) => x.keys), status: g.reduce((m, x) => (RANK[x.status] > RANK[m] ? x.status : m), 'Informational'), title: `${g.length} ${g[0].type.toLowerCase()} reminders for ${g[0].companyName}`, text: g.map((x) => `• ${x.title}`).join('\n') }));
  }

  // Summaries (internal, platform team only)
  const summary = (key, title, text, type = 'System') => {
    const r = route(type, null, null, ['platform_admin']); if (!r) return;
    if (!ledger[key]) out.push({ keys: [key], type, status: 'Informational', companyId: null, companyName: 'All Companies', title, text, ...r });
  };
  const lines = (type) => {
    const subs = db.companies.map((c) => latestSub(c.id)).filter(Boolean);
    const left = (s) => diffDays(today, s.end_date); const win = Number(helpers.licCfg().expiry_reminder_days) || 30;
    if (type === 'Subscription') return `${subs.filter((s) => left(s) >= 0).length} active subscription(s), ${subs.filter((s) => left(s) >= 0 && left(s) <= win).length} expiring within ${win} days, ${subs.filter((s) => left(s) < 0).length} expired.`;
    if (type === 'Payment') { const open = db.invoices.map((i) => ({ i, t: helpers.invTotals(i) })).filter((x) => x.t.balance > 0); return `${open.length} invoice(s) with an outstanding balance, total ${inr(open.reduce((a, x) => a + x.t.balance, 0))}; ${open.filter((x) => x.i.due_date < today).length} overdue.`; }
    if (type === 'Licence') return `${db.licences.filter((l) => l.activations === 0 && !l.suspended).length} key(s) waiting for activation, ${db.licences.filter((l) => l.suspended).length} suspended.`;
    if (type === 'Usage') {
      const p = Number(st.usage_thresholds?.first?.percent) || 80; let n = 0;
      for (const u of db.usage) { const s = latestSub(u.company); if (!s) continue; if ([[u.users, s.max_users], [u.projects, s.max_projects], [u.storage_gb, s.storage_gb]].some(([a, b]) => b > 0 && (a / b) * 100 >= p)) n += 1; }
      return `${n} of ${db.usage.length} companies are at or above ${p}% of a plan limit.`;
    }
    return '';
  };
  let schedules = null;
  if (st.daily_summary) {
    const overdue = db.invoices.filter((i) => helpers.invTotals(i).balance > 0 && i.due_date < today).length;
    summary(`daily:${today}`, 'Daily summary', `${lines('Subscription')} ${overdue} overdue invoice(s). ${lines('Licence')}`);
  }
  const list = st.schedules || [];
  const next = list.map((s) => {
    if (s.enabled === false || !s.next_run || Date.parse(s.next_run) > now.getTime()) return s;
    summary(`sched:${s.id}:${s.next_run}`, s.name, lines(s.type) || `Scheduled notification: ${s.name}.`, s.type);
    const d = new Date(s.next_run); const step = (STEP[s.frequency] || 7) * DAY;
    while (d.getTime() <= now.getTime()) d.setTime(d.getTime() + step);
    return { ...s, next_run: d.toISOString() };
  });
  if (JSON.stringify(next) !== JSON.stringify(list)) schedules = next;
  return { items: out, schedules, blocked: '' };
}
