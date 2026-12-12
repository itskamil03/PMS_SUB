import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = async (email) => (await call('POST', '/auth/login', { email, password: DEMO_PASSWORD }, null)).body.accessToken;
const today = () => new Date().toISOString().slice(0, 10);
const inAYear = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = await login('admin@vd.demo');
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('sign-in and permissions', () => {
  it('rejects a wrong password and unauthenticated calls', async () => {
    expect((await call('POST', '/auth/login', { email: 'admin@vd.demo', password: 'nope' }, null)).status).toBe(401);
    expect((await call('GET', '/companies', null, 'bad-token')).status).toBe(401);
  });
  it('enforces roles on the server, not just in the screens', async () => {
    const viewer = await login('viewer@vd.demo');
    expect((await call('GET', '/companies', null, viewer)).status).toBe(200);
    expect((await call('POST', '/companies', { name: 'X' }, viewer)).status).toBe(403);
    const billing = await login('billing@vd.demo');
    expect((await call('GET', '/licences', null, billing)).status).toBe(403);
    expect((await call('PUT', '/settings', { billing: { default_gst_rate: 18 } }, billing)).status).not.toBe(403);
  });
});

describe('company → subscription → key → activation → billing', () => {
  let company; let sub; let licence; let invoice;

  it('1. registers a company and validates required fields', async () => {
    const bad = await call('POST', '/companies', { name: '' });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.email).toBeTruthy();
    const ok = await call('POST', '/companies', { name: 'Zenith Fitness Pvt. Ltd.', contact_name: 'Meera Shah', email: 'meera@zenith.test', phone: '+91 98765 11111' });
    expect(ok.status).toBe(201);
    company = ok.body;
    expect(company.code).toMatch(/^VD-\d{5}$/);
    expect(company.subscription_status).toBe('No subscription');
  });

  it('2. assigns a plan: key generated and emailed, invoice created with GST', async () => {
    const plans = (await call('GET', '/plans')).body;
    const pro = plans.find((p) => p.name === 'Professional');
    const res = await call('POST', '/subscriptions', { company: company.id, plan: pro.id, start_date: today(), end_date: inAYear() });
    expect(res.status).toBe(201);
    ({ subscription: sub, licence, invoice } = res.body);
    expect(licence.key).toMatch(/^VD-PM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(licence.status).toBe('Awaiting activation');
    expect(licence.emailed_at).toBeTruthy();
    expect(sub.status).toBe('Active');
    expect(invoice.total).toBe(Math.round(pro.price * 1.18));
    expect(invoice.status).toBe('Pending');
  });

  it('refuses a second running subscription for the same company', async () => {
    const res = await call('POST', '/subscriptions', { company: company.id, plan: 1, start_date: today(), end_date: inAYear() });
    expect(res.status).toBe(400);
  });

  it('3-5. the client validates the key, then activates and creates the admin account', async () => {
    const check = (await call('POST', '/public/licence/validate', { key: licence.key }, null)).body;
    expect(check.valid).toBe(true);
    expect(check.plan.name).toBe('Professional');
    expect(check.limits.max_users).toBe(100);
    const wrong = (await call('POST', '/public/licence/validate', { key: 'VD-PM-AAAA-BBBB-CCCC' }, null)).body;
    expect(wrong.valid).toBe(false); expect(wrong.code).toBe('INVALID_KEY');
    const weak = await call('POST', '/public/licence/activate', { key: licence.key, admin_name: 'Meera', admin_email: 'meera@zenith.test', password: 'short' }, null);
    expect(weak.status).toBe(400);
    const act = (await call('POST', '/public/licence/activate', { key: licence.key, admin_name: 'Meera Shah', admin_email: 'meera@zenith.test', password: 'Str0ng!Pass' }, null)).body;
    expect(act.activated).toBe(true);
    expect((await call('GET', `/licences/${licence.id}`)).body.status).toBe('Activated');
  });

  it('a suspended or expired licence cannot be used, reactivating restores it', async () => {
    expect((await call('POST', `/licences/${licence.id}/suspend`, {})).status).toBe(400); // reason required
    await call('POST', `/licences/${licence.id}/suspend`, { reason: 'Payment overdue' });
    const blocked = (await call('POST', '/public/licence/validate', { key: licence.key }, null)).body;
    expect(blocked.valid).toBe(false); expect(blocked.code).toBe('SUSPENDED');
    await call('POST', `/licences/${licence.id}/reactivate`);
    expect((await call('POST', '/public/licence/validate', { key: licence.key }, null)).body.valid).toBe(true);
  });

  it('regenerating the key kills the old one', async () => {
    const old = licence.key;
    const res = (await call('POST', `/licences/${licence.id}/regenerate`)).body;
    expect(res.key).not.toBe(old);
    expect((await call('POST', '/public/licence/validate', { key: old }, null)).body.valid).toBe(false);
    licence = res;
  });

  it('6. billing: partial payment, pending payment ignored, then paid', async () => {
    const half = Math.round(invoice.total / 2);
    await call('POST', '/payments', { invoice: invoice.id, amount: half, mode: 'UPI', date: today(), reference: 'UPI1' });
    expect((await call('GET', `/invoices/${invoice.id}`)).body.status).toBe('Partial');
    const pend = (await call('POST', '/payments', { invoice: invoice.id, amount: invoice.total - half, mode: 'Cheque', date: today(), status: 'Pending' })).body;
    expect((await call('GET', `/invoices/${invoice.id}`)).body.paid).toBe(half);
    const tooMuch = await call('POST', '/payments', { invoice: invoice.id, amount: invoice.total, mode: 'UPI', date: today() });
    expect(tooMuch.status).toBe(400);
    await call('PATCH', `/payments/${pend.id}`, { status: 'Received' });
    const final = (await call('GET', `/invoices/${invoice.id}`)).body;
    expect(final.status).toBe('Paid'); expect(final.balance).toBe(0);
  });

  it('7. renewal extends the end date and bills again; upgrade changes limits', async () => {
    const before = (await call('GET', `/subscriptions/${sub.id}`)).body;
    const res = (await call('POST', `/subscriptions/${sub.id}/renew`, { months: 12, plan: 3 })).body;
    expect(res.subscription.end_date > before.end_date).toBe(true);
    expect(res.subscription.max_users).toBe(500);
    expect(res.invoice.items[0].description).toContain('Enterprise');
  });

  it('every action is written to the activity log', async () => {
    const logs = (await call('GET', '/activity-logs')).body;
    const actions = logs.map((l) => l.action);
    for (const a of ['Created company', 'Assigned subscription', 'Licence activated', 'Suspended licence', 'Recorded payment', 'Renewed subscription']) expect(actions).toContain(a);
  });
});

describe('seed data shows each state', () => {
  it('has active, expiring, expired, suspended and awaiting-activation companies', async () => {
    const subs = (await call('GET', '/subscriptions')).body.map((s) => s.status);
    for (const s of ['Active', 'Expiring', 'Expired', 'Suspended']) expect(subs).toContain(s);
    const lic = (await call('GET', '/licences')).body.map((l) => l.status);
    expect(lic).toContain('Awaiting activation');
  });
});
