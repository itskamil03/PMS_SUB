import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = async (email) => (await call('POST', '/auth/login', { email, password: DEMO_PASSWORD }, null)).body.accessToken;
const pub = (path, body) => call('POST', `/public/licence/${path}`, body, null);
const admin = { admin_name: 'Test Admin', admin_email: 'a@test.dev', password: 'Str0ng!Pass' };

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = await login('admin@vd.demo');
});
afterAll(() => new Promise((r) => srv.close(r)));

const licenceOf = async (companyId) => (await call('GET', '/licences')).body.find((l) => l.company === companyId);

describe('POST /licences/generate', () => {
  it('needs a company with a subscription and confirmation before replacing a key', async () => {
    expect((await call('POST', '/licences/generate', {})).status).toBe(400);
    const c = (await call('POST', '/companies', { name: 'Gen Test Co', contact_name: 'G T', email: 'gen@test.dev', phone: '+91 90000 11111' })).body;
    const none = await call('POST', '/licences/generate', { company: c.id });
    expect(none.status).toBe(400);
    expect(none.body.errors.company[0]).toMatch(/subscription/i);

    const existing = await licenceOf(1);
    const asked = await call('POST', '/licences/generate', { company: 1 });
    expect(asked.status).toBe(409);
    expect((await licenceOf(1)).key).toBe(existing.key);
  });

  it('re-keys with the chosen options stored on the licence; the old key stops working', async () => {
    const before = await licenceOf(4);
    const res = await call('POST', '/licences/generate', { company: 4, regenerate: true, key_type: 'Hardware Bound', activation_limit: 2, environment: 'Staging', deployment_type: 'On-Premise', bind_company: true, offline_grace_days: 14, allow_reactivation: false, ip_restriction: true, notes: 'Pilot', send_email: true });
    expect(res.status).toBe(201);
    const l = res.body.licence;
    expect(l.key).not.toBe(before.key);
    expect(l).toMatchObject({ key_type: 'Hardware Bound', activation_limit: 2, environment: 'Staging', deployment_type: 'On-Premise', bind_company: true, offline_grace_days: 14, allow_reactivation: false, ip_restriction: true, notes: 'Pilot', activations: 0 });
    expect(l.emailed_at).toBeTruthy();
    expect(l).toMatchObject({ generated_by: expect.any(String), email_status: 'Sent' });
    expect(l.generated_by).not.toBe('');
    expect(l.emailed_to).toBeTruthy();
    expect((await pub('validate', { key: before.key })).body.valid).toBe(false);
    const events = (await call('GET', '/licence-events')).body.filter((e) => e.licence === l.id).map((e) => e.type);
    expect(events).toContain('Key regenerated');
    expect((await call('POST', '/licences/generate', { company: 4, regenerate: true, key_type: 'Weird' })).status).toBe(400);
    expect((await call('POST', '/licences/generate', { company: 4, regenerate: true, activation_limit: 0 })).status).toBe(400);
  });

  it('enforces company and hardware binding on activation and records the caller IP', async () => {
    const l = await licenceOf(4);
    const noCode = (await pub('validate', { key: l.key })).body;
    expect(noCode.valid).toBe(false); expect(noCode.code).toBe('COMPANY_MISMATCH');
    const ok = (await pub('validate', { key: l.key, company_code: 'vd-00004' })).body;
    expect(ok.valid).toBe(true);
    expect(ok.licence).toMatchObject({ key_type: 'Hardware Bound', offline_grace_days: 14, activation_limit: 2 });
    const needHw = (await pub('activate', { key: l.key, company_code: 'VD-00004', ...admin })).body;
    expect(needHw.code).toBe('HARDWARE_REQUIRED');
    const act = (await pub('activate', { key: l.key, company_code: 'VD-00004', hardware_id: 'HW-1', ...admin })).body;
    expect(act.activated).toBe(true);
    const other = (await pub('validate', { key: l.key, company_code: 'VD-00004', hardware_id: 'HW-2' })).body;
    expect(other.code).toBe('HARDWARE_MISMATCH');
    const ev = (await call('GET', '/licence-events')).body.find((e) => e.licence === l.id && e.type === 'Activated');
    expect(ev.ip).toBeTruthy();
    expect(ev.plan_name).toBe('Basic');
  });

  it('is limited to roles that can add licences', async () => {
    const viewer = await login('viewer@vd.demo');
    expect((await call('POST', '/licences/generate', { company: 2, regenerate: true }, viewer)).status).toBe(403);
  });
});

describe('suspension and licence settings', () => {
  it('stores the suspension reason and note, and lists the suspension date', async () => {
    const l = await licenceOf(2);
    const res = await call('POST', `/licences/${l.id}/suspend`, { reason: 'Policy Violation', note: 'Shared the key' });
    expect(res.body).toMatchObject({ status: 'Suspended', suspended_reason: 'Policy Violation', suspended_note: 'Shared the key' });
    expect(res.body.suspended_at).toBeTruthy();
    const back = (await call('POST', `/licences/${l.id}/reactivate`)).body;
    expect(back.status).not.toBe('Suspended'); expect(back.suspended_reason).toBe('');
  });

  it('applies saved settings: manual suspension off, plan changes off, offline grace, default limits', async () => {
    const cur = (await call('GET', '/config/licence-settings')).body;
    expect(cur.allow_manual_suspension).toBe(true);
    await call('PUT', '/config/licence-settings', { allow_manual_suspension: false, allow_plan_change: false, offline_grace_days: 3 });
    const l = await licenceOf(2);
    expect((await call('POST', `/licences/${l.id}/suspend`, { reason: 'Manual Suspension' })).status).toBe(400);
    expect((await call('POST', `/subscriptions/${l.subscription}/renew`, { months: 12, plan: 1 })).status).toBe(400);
    expect((await call('POST', `/subscriptions/${l.subscription}/renew`, { months: 12 })).status).toBe(200); // same plan is still a renewal
    expect((await pub('validate', { key: l.key })).body.licence.offline_grace_days).toBe(3);
    await call('PUT', '/config/licence-settings', { allow_manual_suspension: true, allow_plan_change: true, offline_grace_days: 7 });
  });

  it('auto-suspends for overdue payments only when the policy is on, after the grace period', async () => {
    const overdueFor = (await call('GET', '/invoices')).body.filter((i) => i.balance > 0 && i.status !== 'Paid');
    const target = overdueFor.find((i) => i.due_date < new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10));
    expect(target).toBeTruthy();
    const lic = await licenceOf(target.company);
    expect((await call('GET', '/licences')).body.find((x) => x.id === lic.id).status).not.toBe('Suspended');
    await call('PUT', '/config/licence-settings', { auto_suspend_on: 'Payment Overdue', payment_grace_days: 3 });
    const after = (await call('GET', '/licences')).body.find((x) => x.id === lic.id);
    expect(after.status).toBe('Suspended'); expect(after.suspended_reason).toBe('Payment Overdue');
    await call('PUT', '/config/licence-settings', { auto_suspend_on: 'Never' });
  });

  it('serves email templates from the store', async () => {
    const rows = (await call('GET', '/store/licence-email-templates')).body;
    expect(rows.map((r) => r.key)).toEqual(['activation', 'assignment', 'renewal', 'expiry', 'suspension', 'reactivation']);
  });
});

describe('licence settings enforced on keys (activation mode, validity, binding, sharing, expiry, reminders)', () => {
  const setCfg = (patch) => call('PUT', '/config/licence-settings', patch);
  const regen = async (company, extra = {}) => (await call('POST', '/licences/generate', { company, regenerate: true, ...extra })).body.licence;

  it('exposes the company industry on every licence', async () => {
    expect((await licenceOf(1)).industry).toBe('Manufacturing');
  });

  it('Licence Validity: a shorter key validity ends the key before the subscription; "subscription" follows it', async () => {
    const short = await regen(2, { key_validity: 3 });
    expect(short.key_validity).toBe(3);
    expect(short.key_valid_until).toBeTruthy();
    expect(short.key_valid_until < short.subscription_end_date).toBe(true);
    expect(short.end_date).toBe(short.key_valid_until);
    const v = (await pub('validate', { key: short.key })).body;
    expect(v.valid).toBe(true);
    expect(v.valid_until).toBe(short.key_valid_until);
    expect(v.subscription_valid_until).toBe(short.subscription_end_date);
    const full = await regen(2, { key_validity: 'subscription' });
    expect(full.key_valid_until).toBeNull();
    expect(full.end_date).toBe(full.subscription_end_date);
    expect((await call('POST', '/licences/generate', { company: 2, regenerate: true, key_validity: 99 })).status).toBe(400);
  });

  it('Activation Mode: offline keys skip periodic re-validation and carry a grace period', async () => {
    const off = await regen(2, { activation_mode: 'offline', offline_grace: false, offline_grace_days: 0 });
    expect(off.activation_mode).toBe('offline');
    const p = (await pub('validate', { key: off.key })).body.licence;
    expect(p).toMatchObject({ activation_mode: 'offline', requires_periodic_validation: false, validation_interval: 'Never' });
    expect(p.offline_grace_days).toBeGreaterThan(0);
    const on = await regen(2, { activation_mode: 'online' });
    const q = (await pub('validate', { key: on.key })).body.licence;
    expect(q).toMatchObject({ activation_mode: 'online', requires_periodic_validation: true });
    expect(q.validation_interval).not.toBe('Never');
    // the setting is the default for new keys
    await setCfg({ activation_mode: 'offline' });
    expect((await regen(2)).activation_mode).toBe('offline');
    await setCfg({ activation_mode: 'online' });
    expect((await call('POST', '/licences/generate', { company: 2, regenerate: true, activation_mode: 'weird' })).status).toBe(400);
  });

  it('Bind with Domain: the first domain is bound and other domains are refused', async () => {
    const l = await regen(1, { bind_domain: true });
    expect(l.bind_domain).toBe(true);
    expect((await pub('activate', { key: l.key, ...admin })).body.code).toBe('DOMAIN_REQUIRED');
    expect((await pub('activate', { key: l.key, ...admin, domain: 'pms.khetan.test' })).body.activated).toBe(true);
    expect((await pub('validate', { key: l.key, domain: 'other.test' })).body.code).toBe('DOMAIN_MISMATCH');
    expect((await pub('validate', { key: l.key, domain: 'pms.khetan.test' })).body.valid).toBe(true);
  });

  it('Prevent Key Sharing: a second device is refused unless the switch is off or re-activation is allowed', async () => {
    const l = await regen(7, { allow_reactivation: false });
    expect((await pub('activate', { key: l.key, ...admin, hardware_id: 'HW-A' })).body.activated).toBe(true);
    expect((await pub('validate', { key: l.key, hardware_id: 'HW-A' })).body.valid).toBe(true);
    expect((await pub('validate', { key: l.key, hardware_id: 'HW-B' })).body.code).toBe('KEY_SHARED');
    await setCfg({ prevent_key_sharing: false });
    expect((await pub('validate', { key: l.key, hardware_id: 'HW-B' })).body.code).toBe('HARDWARE_MISMATCH');
    await setCfg({ prevent_key_sharing: true });
    const re = await regen(7, { allow_reactivation: true });
    expect((await pub('activate', { key: re.key, ...admin, hardware_id: 'HW-A' })).body.activated).toBe(true);
    expect((await pub('activate', { key: re.key, ...admin, hardware_id: 'HW-B' })).body.activated).toBe(true);
    expect((await pub('validate', { key: re.key, hardware_id: 'HW-B' })).body.valid).toBe(true);
  });

  it('Auto-expire After End Date: when off, an expired licence keeps working and is not marked Expired', async () => {
    const lic = await licenceOf(5);
    expect(lic.status).toBe('Expired');
    expect((await pub('validate', { key: lic.key })).body.code).toBe('EXPIRED');
    await setCfg({ auto_expire_after_end: false });
    const open = (await pub('validate', { key: lic.key })).body;
    expect(open.valid).toBe(true);
    expect(open.expired_but_allowed).toBe(true);
    expect((await licenceOf(5)).status).not.toBe('Expired');
    await setCfg({ auto_expire_after_end: true });
    expect((await licenceOf(5)).status).toBe('Expired');
  });

  it('client-side switches are passed to the software on validate', async () => {
    const l = await regen(1, { bind_domain: false });
    await setCfg({ allow_company_view: false, usage_alerts: true, show_expiry_warning: false });
    const v = (await pub('validate', { key: l.key })).body;
    expect(v).toMatchObject({ company_can_view_subscription: false, show_expiry_warning: false });
    expect(v.usage_alert).toEqual({ enabled: true, threshold_percent: 80 });
    await setCfg({ allow_company_view: true, usage_alerts: false, show_expiry_warning: true });
  });

  it('Renewal reminders: one email event per reminder frequency inside the window, none when switched off', async () => {
    const emails = async (match) => (await call('GET', '/licence-events')).body.filter((e) => e.company === 3 && e.type === 'Emailed' && e.note.startsWith(match));
    await call('GET', '/licences');
    const first = (await emails('Renewal reminder')).length;
    expect(first).toBe(1);
    await call('GET', '/licences');
    expect((await emails('Renewal reminder')).length).toBe(1);
    await setCfg({ renewal_reminder: false, reminder_frequency_days: 0 });
    await call('GET', '/licences');
    expect((await emails('Renewal reminder')).length).toBe(1);
    await setCfg({ renewal_reminder: true, reminder_frequency_days: 3 });
  });

  it('Expiry notice email is sent once for an expired licence and respects its switch', async () => {
    // a fresh server, so no earlier request has already run the housekeeping that sends the notice
    const fresh = createDemoServer({ quiet: true }).server;
    await new Promise((r) => fresh.listen(0, r));
    const fb = `http://localhost:${fresh.address().port}/api`;
    const fcall = async (method, path, body, tok) => { const r = await fetch(`${fb}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return r.json(); };
    try {
      const tk = (await fcall('POST', '/auth/login', { email: 'admin@vd.demo', password: DEMO_PASSWORD })).accessToken;
      const notes = async () => (await fcall('GET', '/licence-events', null, tk)).filter((e) => e.company === 5 && e.type === 'Emailed' && e.note.startsWith('Expiry notice'));
      await fcall('PUT', '/config/licence-settings', { email_expiry: false }, tk);
      await fcall('GET', '/licences', null, tk);
      expect((await notes()).length).toBe(0);
      await fcall('PUT', '/config/licence-settings', { email_expiry: true }, tk);
      await fcall('GET', '/licences', null, tk); await fcall('GET', '/licences', null, tk);
      expect((await notes()).length).toBe(1);
    } finally { await new Promise((r) => fresh.close(r)); }
  });

  it('Subscription assignment email follows its switch', async () => {
    const c = (await call('POST', '/companies', { name: 'Assign Mail Co', contact_name: 'A M', email: 'am@test.dev', phone: '+91 90000 22222' })).body;
    const plans = (await call('GET', '/plans')).body;
    const end = new Date(); end.setFullYear(end.getFullYear() + 1);
    const res = await call('POST', '/subscriptions', { company: c.id, plan: plans[0].id, start_date: new Date().toISOString().slice(0, 10), end_date: end.toISOString().slice(0, 10) });
    expect(res.status).toBe(201);
    const ev = (await call('GET', '/licence-events')).body.filter((e) => e.company === c.id && e.type === 'Emailed').map((e) => e.note);
    expect(ev.some((n) => n.startsWith('Subscription assignment email'))).toBe(true);
  });
});
