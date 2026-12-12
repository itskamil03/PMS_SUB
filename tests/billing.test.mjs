import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const today = () => new Date().toISOString().slice(0, 10);
const year = new Date().getFullYear();
const item = [{ description: 'Setup fee', qty: 1, rate: 1000 }];

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = (await call('POST', '/auth/login', { email: 'admin@vd.demo', password: DEMO_PASSWORD }, null)).body.accessToken;
});
afterAll(() => new Promise((r) => srv.close(r)));

const setCfg = (patch) => call('PUT', '/config/payment-settings', patch);
const newInvoice = async () => (await call('POST', '/invoices', { company: 1, items: item })).body;

describe('invoice numbering from Payment Settings', () => {
  it('uses the configured prefix and never goes below the starting number', async () => {
    await setCfg({ invoice_prefix: 'VDX', invoice_start_number: 1001 });
    const a = await newInvoice();
    expect(a.number).toBe(`VDX-${year}-1001`);
    const b = await newInvoice();
    expect(b.number).toBe(`VDX-${year}-1002`);
  });
  it('continues after the highest existing number when the start is lower', async () => {
    await setCfg({ invoice_prefix: 'INV', invoice_start_number: 1 });
    const a = await newInvoice();
    const seq = Number(a.number.split('-')[2]);
    const b = await newInvoice();
    expect(Number(b.number.split('-')[2])).toBe(seq + 1);
    expect(a.number.startsWith(`INV-${year}-`)).toBe(true);
  });
});

describe('payment switches', () => {
  it('rejects a partial payment when partial payments are off, accepts the full balance', async () => {
    await setCfg({ allow_partial_payment: false, auto_update_invoice_status: true });
    const inv = await newInvoice();
    const part = await call('POST', '/payments', { invoice: inv.id, amount: 500, mode: 'UPI', date: today() });
    expect(part.status).toBe(400);
    expect(part.body.errors.amount[0]).toMatch(/Partial payments are turned off/);
    const full = await call('POST', '/payments', { invoice: inv.id, amount: inv.balance, mode: 'UPI', date: today() });
    expect(full.status).toBe(201);
    expect(full.body.status).toBe('Received');
  });
  it('accepts a partial payment when they are on, and the invoice becomes Partial', async () => {
    await setCfg({ allow_partial_payment: true });
    const inv = await newInvoice();
    const part = await call('POST', '/payments', { invoice: inv.id, amount: 500, mode: 'UPI', date: today() });
    expect(part.status).toBe(201);
    expect((await call('GET', `/invoices/${inv.id}`)).body.status).toBe('Partial');
  });
  it('saves new payments as Pending when automatic invoice update is off', async () => {
    await setCfg({ allow_partial_payment: true, auto_update_invoice_status: false });
    const inv = await newInvoice();
    const p = await call('POST', '/payments', { invoice: inv.id, amount: inv.balance, mode: 'Cash', date: today() });
    expect(p.body.status).toBe('Pending');
    expect((await call('GET', `/invoices/${inv.id}`)).body.status).not.toBe('Paid');
    await setCfg({ auto_update_invoice_status: true });
    expect((await call('PATCH', `/payments/${p.body.id}`, { status: 'Received' })).status).toBe(200);
    expect((await call('GET', `/invoices/${inv.id}`)).body.status).toBe('Paid');
  });
  it('never lets a payment exceed the balance', async () => {
    const inv = await newInvoice();
    expect((await call('POST', '/payments', { invoice: inv.id, amount: inv.balance + 1, mode: 'UPI', date: today() })).status).toBe(400);
  });
});

describe('send invoice', () => {
  it('records the send and returns the recipient', async () => {
    const inv = await newInvoice();
    const r = await call('POST', `/invoices/${inv.id}/send`);
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.sent_to).toContain('@');
    expect((await call('POST', '/invoices/9999/send')).status).toBe(404);
  });
});

describe('draft invoices', () => {
  it('saves a draft with no number, ignores it in KPIs, and issues it into Pending', async () => {
    await setCfg({ invoice_prefix: 'INV', invoice_start_number: 1 });
    const before = (await call('GET', '/invoices')).body.length;
    const d = await call('POST', '/invoices', { company: 1, items: item, draft: true });
    expect(d.status).toBe(201);
    expect(d.body.status).toBe('Draft');
    expect(d.body.number).toBe('');
    expect(d.body.balance).toBe(0);
    expect((await call('GET', '/invoices')).body.length).toBe(before);
    expect((await call('GET', '/invoices?include_drafts=1')).body.some((i) => i.id === d.body.id && i.status === 'Draft')).toBe(true);
    expect((await call('GET', '/invoices?company=1')).body.some((i) => i.draft)).toBe(false);
    // a draft does not consume an invoice number
    const next = await newInvoice();
    const edited = await call('PATCH', `/invoices/${d.body.id}`, { items: [{ description: 'Changed', qty: 2, rate: 500 }], draft: false, number: 'HACK' });
    expect(edited.body.items[0].description).toBe('Changed');
    expect(edited.body.status).toBe('Draft');
    expect(edited.body.number).toBe('');
    const issued = await call('POST', `/invoices/${d.body.id}/issue`);
    expect(issued.status).toBe(200);
    expect(issued.body.status).toMatch(/Pending|Overdue/);
    expect(Number(issued.body.number.split('-')[2])).toBe(Number(next.number.split('-')[2]) + 1);
    expect((await call('POST', `/invoices/${d.body.id}/issue`)).status).toBe(400);
    expect((await call('DELETE', `/invoices/${d.body.id}`)).status).toBe(400);
  });
  it('blocks sending, reminders and payments on a draft, and drafts can be deleted', async () => {
    const d = (await call('POST', '/invoices', { company: 1, items: item, draft: true })).body;
    expect((await call('POST', `/invoices/${d.id}/send`)).status).toBe(400);
    expect((await call('POST', `/invoices/${d.id}/remind`)).status).toBe(400);
    expect((await call('POST', '/payments', { invoice: d.id, amount: 100, mode: 'UPI', date: today() })).status).toBe(400);
    expect((await call('DELETE', `/invoices/${d.id}`)).status).toBe(200);
    expect((await call('GET', `/invoices/${d.id}`)).status).toBe(404);
  });
});

describe('payment reminders', () => {
  it('records count, last reminded date, activity log and a notification', async () => {
    await setCfg({ allow_payment_reminders: true, reminder_gap_days: 1 });
    const inv = await newInvoice();
    const notesBefore = (await call('GET', '/store/notifications')).body.length;
    const r = await call('POST', `/invoices/${inv.id}/remind`);
    expect(r.status).toBe(200);
    expect(r.body.reminder_count).toBe(1);
    expect(r.body.last_reminded_at).toBeTruthy();
    expect(r.body.reminder_sent_to).toContain('@');
    expect(r.body.notification_created).toBe(true);
    expect((await call('GET', '/store/notifications')).body.length).toBe(notesBefore + 1);
    const logs = (await call('GET', '/activity-logs')).body;
    expect(logs.some((l) => l.action === 'Sent payment reminder' && l.details.includes(inv.number))).toBe(true);
    // second one the same day is refused by the minimum gap; with the gap off it goes through
    expect((await call('POST', `/invoices/${inv.id}/remind`)).status).toBe(400);
    await setCfg({ reminder_gap_days: 0 });
    expect((await call('POST', `/invoices/${inv.id}/remind`)).body.reminder_count).toBe(2);
  });
  it('refuses paid invoices and respects the on/off switch', async () => {
    await setCfg({ allow_payment_reminders: true, reminder_gap_days: 0, allow_partial_payment: true, auto_update_invoice_status: true });
    const paid = await newInvoice();
    await call('POST', '/payments', { invoice: paid.id, amount: paid.balance, mode: 'UPI', date: today() });
    expect((await call('POST', `/invoices/${paid.id}/remind`)).status).toBe(400);
    const open = await newInvoice();
    await setCfg({ allow_payment_reminders: false });
    const off = await call('POST', `/invoices/${open.id}/remind`);
    expect(off.status).toBe(400);
    expect(off.body.detail).toMatch(/turned off/);
    await setCfg({ allow_payment_reminders: true });
  });
});

describe('payment receipts', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const pay = async (receipt) => { await setCfg({ allow_partial_payment: true, auto_update_invoice_status: true }); const inv = await newInvoice(); return call('POST', '/payments', { invoice: inv.id, amount: 100, mode: 'UPI', date: today(), receipt }); };
  it('stores a receipt, hides the data in lists and serves it from /receipt', async () => {
    const r = await pay({ name: 'slip.png', type: 'image/png', size: 8, data: png });
    expect(r.status).toBe(201);
    expect(r.body.has_receipt).toBe(true);
    expect(r.body.receipt).toBeUndefined();
    const list = (await call('GET', '/payments')).body.find((p) => p.id === r.body.id);
    expect(list.has_receipt).toBe(true);
    expect(JSON.stringify(list)).not.toContain('base64');
    const got = await call('GET', `/payments/${r.body.id}/receipt`);
    expect(got.status).toBe(200);
    expect(got.body.data).toBe(png);
    expect(got.body.name).toBe('slip.png');
    const none = await pay(undefined);
    expect(none.body.has_receipt).toBe(false);
    expect((await call('GET', `/payments/${none.body.id}/receipt`)).status).toBe(404);
  });
  it('rejects wrong types and files over 1 MB', async () => {
    const bad = await pay({ name: 'x.gif', type: 'image/gif', size: 8, data: 'data:image/gif;base64,R0lGODlhAQ==' });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.receipt[0]).toMatch(/PDF, JPG or PNG/);
    const big = await pay({ name: 'big.pdf', type: 'application/pdf', size: 10, data: `data:application/pdf;base64,${'A'.repeat(1_500_000)}` });
    expect(big.status).toBe(400);
    expect(big.body.errors.receipt[0]).toMatch(/1 MB/);
  });
});
