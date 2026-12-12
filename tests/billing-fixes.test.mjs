import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const today = () => new Date().toISOString().slice(0, 10);
const year = new Date().getFullYear();

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = (await call('POST', '/auth/login', { email: 'admin@vd.demo', password: DEMO_PASSWORD }, null)).body.accessToken;
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('Reset Invoice Number', () => {
  it('restarts at the starting number but never repeats a number already used', async () => {
    await call('PUT', '/config/payment-settings', { invoice_prefix: 'RST', invoice_start_number: 1, invoice_reset_after_id: 0 });
    const a = (await call('POST', '/invoices', { company: 1, items: [{ description: 'x', qty: 1, rate: 100 }] })).body;
    const b = (await call('POST', '/invoices', { company: 1, items: [{ description: 'x', qty: 1, rate: 100 }] })).body;
    expect(a.number).toBe(`RST-${year}-0001`);
    expect(b.number).toBe(`RST-${year}-0002`);
    await call('PUT', '/config/payment-settings', { invoice_start_number: 1, invoice_reset_after_id: b.id });
    const c = (await call('POST', '/invoices', { company: 1, items: [{ description: 'x', qty: 1, rate: 100 }] })).body;
    expect(c.number).toBe(`RST-${year}-0003`);
    await call('PUT', '/config/payment-settings', { invoice_prefix: 'RS2', invoice_start_number: 1, invoice_reset_after_id: c.id });
    const d = (await call('POST', '/invoices', { company: 1, items: [{ description: 'x', qty: 1, rate: 100 }] })).body;
    expect(d.number).toBe(`RS2-${year}-0001`);
  });
});

describe('payment with "activate subscription"', () => {
  it('reactivates a licence suspended for non-payment once the invoice is paid in full', async () => {
    await call('PUT', '/config/payment-settings', { auto_update_invoice_status: true, allow_partial_payment: true });
    const licences = (await call('GET', '/licences')).body;
    const held = licences.find((l) => l.suspended && /payment/i.test(l.suspended_reason || ''));
    expect(held).toBeTruthy();
    const inv = (await call('POST', '/invoices', { company: held.company, subscription: held.subscription, items: [{ description: 'Renewal', qty: 1, rate: 1000 }] })).body;
    const pay = await call('POST', '/payments', { invoice: inv.id, amount: inv.balance, mode: 'UPI', date: today(), activate_subscription: true });
    expect(pay.status).toBe(201);
    expect(pay.body.subscription_reactivated).toBe(true);
    const after = (await call('GET', '/licences')).body.find((l) => l.id === held.id);
    expect(after.suspended).toBe(false);
  });
  it('leaves the licence alone when the flag is off', async () => {
    const lic = (await call('POST', '/licences/' + (await call('GET', '/licences')).body[0].id + '/suspend', { reason: 'Payment Overdue' })).body;
    const inv = (await call('POST', '/invoices', { company: lic.company, subscription: lic.subscription, items: [{ description: 'x', qty: 1, rate: 500 }] })).body;
    const pay = await call('POST', '/payments', { invoice: inv.id, amount: inv.balance, mode: 'UPI', date: today() });
    expect(pay.body.subscription_reactivated).toBeUndefined();
    expect((await call('GET', '/licences')).body.find((l) => l.id === lic.id).suspended).toBe(true);
  });
});
