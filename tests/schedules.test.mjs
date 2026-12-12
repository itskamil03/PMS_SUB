import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';
import { buildScheduled, dueThreshold, inSendWindow, parseReminderDays } from '../demo/schedules.mjs';
import { collectNotifications } from '../src/lib/alerts.js';

let base; let srv; let token;
const DAY = 86400000;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const run = (body = {}) => call('POST', '/notifications/run-schedules', body);
const settings = async () => (await call('GET', '/config/notification-settings')).body;
const rows = async () => (await call('GET', '/store/notifications')).body;
const emailLogs = async () => (await call('GET', '/activity-logs')).body.filter((l) => l.action === 'Sent notification e-mail (simulated)');

beforeEach(async () => {
  srv = createDemoServer({ quiet: true }).server; // fresh data for every test
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = (await call('POST', '/auth/login', { email: 'admin@vd.demo', password: DEMO_PASSWORD }, null)).body.accessToken;
});
afterEach(() => new Promise((r) => srv.close(r)));

describe('reminder day helpers', () => {
  it('parses rule text and picks the nearest reached threshold', () => {
    expect(parseReminderDays('30, 15, 7, 3, 1 Days Before', 5)).toEqual([30, 15, 7, 3, 1]);
    expect(parseReminderDays('30, 15, 7, 3, 1 Days Before', 2)).toEqual([30, 15]);
    expect(parseReminderDays('1 Day Before & On Day')).toEqual([1, 0]);
    expect(parseReminderDays('When usage reaches 80%')).toEqual([]);
    expect(dueThreshold([30, 15, 7], 10)).toBe(15); expect(dueThreshold([30, 15, 7], 40)).toBeNull(); expect(dueThreshold([30, 15, 7], 0)).toBe(7);
  });
  it('honours allowed send days and send time', () => {
    const sat = new Date(2026, 5, 13, 10, 0); const mon10 = new Date(2026, 5, 15, 10, 0); const mon8 = new Date(2026, 5, 15, 8, 0);
    const gs = { send_days: 'Monday – Friday', send_time: '09:00' };
    expect(inSendWindow(sat, gs)).toBe(false); expect(inSendWindow(mon8, gs)).toBe(false); expect(inSendWindow(mon10, gs)).toBe(true);
    expect(inSendWindow(sat, { ...gs, send_days: 'Every day' })).toBe(true);
  });
});

describe('scheduler', () => {
  it('creates subscription, invoice and summary notifications once, and logs the simulated e-mails', async () => {
    const first = (await run()).body;
    expect(first.created).toBeGreaterThan(0);
    const titles = first.items.map((n) => `${n.type}|${n.company}|${n.title}`);
    expect(titles.some((t) => t.startsWith('Subscription|Bright Solutions|') && /10 Days/.test(t))).toBe(true); // 10 days left -> the 15 day reminder
    expect(titles.some((t) => t.startsWith('Subscription|Prakriti Solar Pvt. Ltd.|'))).toBe(true); // 25 days left -> the 30 day reminder
    expect(first.items.some((n) => n.type === 'Payment' && n.status === 'Action Required')).toBe(true); // overdue invoices
    expect(first.items.every((n) => n.kind === 'scheduled' && n.channels.length > 0 && n.source_keys.length > 0)).toBe(true);
    const sub = first.items.find((n) => n.company === 'Bright Solutions' && n.type === 'Subscription');
    expect(sub.emailed_to).toEqual(['amit@bright.test', 'support@venturingdigitally.test']);
    expect((await emailLogs()).length).toBeGreaterThan(0);
    expect((await rows()).filter((r) => r.kind === 'scheduled')).toHaveLength(first.created);
    const again = (await run()).body;
    expect(again.created).toBe(0); // deduped
  });
  it('moves to the next threshold as the date approaches, never repeating one', async () => {
    const a = (await run()).body.items.find((n) => n.company === 'Bright Solutions' && n.type === 'Subscription');
    expect(a.source_keys[0]).toMatch(/:15$/);
    const later = (await run({ now: new Date(Date.now() + 4 * DAY).toISOString() })).body.items.filter((n) => n.company === 'Bright Solutions' && n.type === 'Subscription');
    expect(later).toHaveLength(1); expect(later[0].source_keys[0]).toMatch(/:7$/); expect(later[0].title).toMatch(/6 Days/);
    expect((await run({ now: new Date(Date.now() + 4 * DAY).toISOString() })).body.items.filter((n) => n.company === 'Bright Solutions' && n.type === 'Subscription')).toHaveLength(0);
  });
  it('follows the configured reminder days and the enabled flag', async () => {
    const s = await settings();
    await call('PUT', '/config/notification-settings', { reminder_rules: s.reminder_rules.map((r) => (r.event === 'Subscription Expiry' ? { ...r, schedule: '1 Days Before', count: 1 } : r)) });
    expect((await run()).body.items.filter((n) => n.type === 'Subscription')).toHaveLength(0);
    await call('PUT', '/config/notification-settings', { reminder_rules: s.reminder_rules.map((r) => (r.event === 'Subscription Expiry' ? { ...r, enabled: false } : r)) });
    expect((await run()).body.items.filter((n) => n.type === 'Subscription')).toHaveLength(0);
  });
  it('respects the master switch, type switch, channels and the matrix', async () => {
    const s = await settings();
    await call('PUT', '/config/notification-settings', { system_enabled: false });
    const off = (await run()).body; expect(off.created).toBe(0); expect(off.blocked).toMatch(/off/i);
    await call('PUT', '/config/notification-settings', { system_enabled: true, types: { ...s.types, payment: { ...s.types.payment, enabled: false } } });
    expect((await run()).body.items.some((n) => n.type === 'Payment')).toBe(false);

    srv.close(); // new server for a clean ledger
    srv = createDemoServer({ quiet: true }).server; await new Promise((r) => srv.listen(0, r)); base = `http://localhost:${srv.address().port}/api`;
    token = (await call('POST', '/auth/login', { email: 'admin@vd.demo', password: DEMO_PASSWORD }, null)).body.accessToken;
    await call('PUT', '/config/notification-settings', { email_enabled: false });
    const noMail = (await run()).body; expect(noMail.created).toBeGreaterThan(0);
    expect(noMail.items.every((n) => n.channels.join() === 'inapp' && n.emailed_to.length === 0)).toBe(true);
    expect(await emailLogs()).toHaveLength(0);
  });
  it('an e-mail-only notification is not shown in the in-app list', () => {
    const manual = [{ id: 1, kind: 'scheduled', title: 'A', text: '', type: 'Subscription', status: 'Reminder', company: 'X', channels: ['email'], created_at: new Date().toISOString() }, { id: 2, kind: 'scheduled', title: 'B', text: '', type: 'Subscription', status: 'Reminder', company: 'X', channels: ['email', 'inapp'], created_at: new Date().toISOString() }];
    expect(collectNotifications({ manual }).map((n) => n.title)).toEqual(['B']);
  });
  it('the lazy run on reads and the send window', async () => {
    const s = await settings();
    await call('PUT', '/config/notification-settings', { schedule: { ...s.schedule, send_days: 'Every day', send_time: '00:00' } });
    expect((await rows()).filter((r) => r.kind === 'scheduled').length).toBeGreaterThan(0); // created by the read itself
    const sunday = new Date(2026, 5, 14, 12, 0);
    await call('PUT', '/config/notification-settings', { schedule: { ...s.schedule, send_days: 'Monday – Friday', send_time: '09:00' } });
    const closed = (await run({ force: false, now: sunday.toISOString() })).body;
    expect(closed.created).toBe(0); expect(closed.blocked).toMatch(/send days/i);
  });
  it('runs recurring schedules when due and moves their next run forward', async () => {
    const before = (await settings()).schedules.find((x) => x.id === 1);
    const now = new Date(Date.parse(before.next_run) + 3600000);
    const r = (await run({ now: now.toISOString() })).body;
    const summary = r.items.find((n) => n.title === 'Weekly Usage Summary');
    expect(summary).toBeTruthy(); expect(summary.text).toMatch(/companies are at or above 80%/); expect(summary.recipients).toEqual(['Platform Admin (Internal)']);
    const after = (await settings()).schedules.find((x) => x.id === 1);
    expect(Date.parse(after.next_run)).toBe(Date.parse(before.next_run) + 7 * DAY);
  });
  it('deleting a scheduled notification does not bring it back', async () => {
    const created = (await run()).body.items; const victim = created[0];
    await call('DELETE', `/store/notifications/${victim.id}`);
    expect((await run()).body.created).toBe(0);
    expect((await rows()).some((r) => r.id === victim.id)).toBe(false);
  });
  it('can only be run by someone who may edit notifications', async () => {
    const v = (await call('POST', '/auth/login', { email: 'viewer@vd.demo', password: DEMO_PASSWORD }, null)).body.accessToken;
    expect((await call('POST', '/notifications/run-schedules', {}, v)).status).toBe(403);
  });
});

describe('combine option (pure)', () => {
  it('merges reminders of one company and type into a single notification', () => {
    const company = { id: 1, name: 'Acme', email: 'a@acme.test' };
    const matrix = { payment: { company_admin: { email: true, inapp: true } } };
    const settings = { daily_summary: false, types: { payment: { enabled: true } }, matrix, schedule: { combine: true, send_days: 'Every day' }, reminder_rules: [{ event: 'Payment Due / Pending', schedule: '7, 3 Days Before', count: 2, enabled: true }] };
    const inv = (id) => ({ id, number: `INV-${id}`, company: 1, due_date: new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10) });
    const db = { companies: [company], subscriptions: [], licences: [], usage: [], invoices: [inv(1), inv(2)] };
    const helpers = { company: () => company, plan: () => null, licCfg: () => ({}), invTotals: () => ({ balance: 100 }) };
    const separate = buildScheduled({ now: new Date(), settings: { ...settings, schedule: { ...settings.schedule, combine: false } }, db, helpers, force: true }).items;
    const merged = buildScheduled({ now: new Date(), settings, db, helpers, force: true }).items;
    expect(separate).toHaveLength(2); expect(merged).toHaveLength(1);
    expect(merged[0].keys).toHaveLength(2); expect(merged[0].title).toMatch(/2 payment reminders for Acme/);
  });
});
