import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = async (email) => (await call('POST', '/auth/login', { email, password: DEMO_PASSWORD }, null)).body.accessToken;

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = await login('admin@vd.demo');
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('integrations', () => {
  it('stores only the last 4 characters of a secret and never echoes it', async () => {
    const r = await call('PUT', '/integrations/payment', { enabled: false, config: { provider: 'Razorpay', key_id: 'rzp_test_abc' }, secrets: { key_secret: 'super-secret-value-9876' } });
    expect(r.status).toBe(200);
    expect(r.body.secrets.key_secret).toEqual({ configured: true, last4: '9876' });
    expect(r.body.configured).toBe(true);
    const list = await call('GET', '/integrations');
    expect(JSON.stringify(list.body)).not.toContain('super-secret-value');
    expect(JSON.stringify((await call('GET', '/config/integrations')).body)).not.toContain('super-secret-value');
  });
  it('refuses to enable an incomplete integration and fails its simulated test', async () => {
    expect((await call('PUT', '/integrations/sms', { enabled: true, config: {} })).status).toBe(422);
    const t = await call('POST', '/integrations/sms/test');
    expect(t.body.simulated).toBe(true); expect(t.body.ok).toBe(false); expect(t.body.last_test_status).toBe('Failed');
  });
  it('simulated test succeeds when configured and is logged', async () => {
    const t = await call('POST', '/integrations/email/test');
    expect(t.body.ok).toBe(true); expect(t.body.last_tested_at).toBeTruthy();
    const logs = (await call('GET', '/activity-logs')).body;
    expect(logs.some((l) => l.action === 'Tested integration (simulated)')).toBe(true);
  });
});

describe('backups, export and cleanup', () => {
  it('creates a backup sized from the real export and downloads it without secrets', async () => {
    const b = await call('POST', '/settings/backup');
    expect(b.status).toBe(201);
    const snap = await call('GET', `/settings/export?backup=${b.body.id}`);
    expect(Buffer.byteLength(JSON.stringify(snap.body))).toBe(b.body.size_bytes);
    const text = JSON.stringify(snap.body);
    expect(text).not.toContain(DEMO_PASSWORD);
    expect(text).not.toMatch(/"password"/);
    expect(snap.body.companies.length).toBeGreaterThan(0);
    expect((await call('GET', '/store/backups')).body).toHaveLength(1);
  });
  it('prunes backups beyond the retention count', async () => {
    await call('PUT', '/config/maintenance-settings', { backup_retention_count: 2 });
    for (let i = 0; i < 3; i++) await call('POST', '/settings/backup');
    expect((await call('GET', '/store/backups')).body).toHaveLength(2);
  });
  it('clears activity logs older than N days only', async () => {
    const before = (await call('GET', '/activity-logs')).body.length;
    const r = await call('POST', '/settings/cleanup', { action: 'logs', days: 30 });
    expect(r.status).toBe(200);
    const after = (await call('GET', '/activity-logs')).body.length;
    expect(after).toBe(before - r.body.removed + 1); // +1 for the cleanup entry itself
    expect((await call('POST', '/settings/cleanup', { action: 'logs', days: 0 })).status).toBe(422);
  });
  it('clears read notifications', async () => {
    const m = await call('POST', '/store/notifications', { title: 'x', text: 'y', type: 'Custom', status: 'Informational' });
    await call('PUT', '/config/notification-state', { read: { [`n-${m.body.id}`]: true, 'exp-1': true }, archived: {} });
    const r = await call('POST', '/settings/cleanup', { action: 'notifications_read' });
    expect(r.body.removed).toBe(1);
    expect((await call('GET', '/store/notifications')).body.some((n) => n.id === m.body.id)).toBe(false);
    expect((await call('GET', '/config/notification-state')).body.archived['exp-1']).toBe(true);
  });
  it('needs manage permission', async () => {
    const support = await login('isha@vd.demo');
    expect((await call('POST', '/settings/backup', null, support)).status).toBe(403);
    expect((await call('GET', '/settings/export', null, support)).status).toBe(403);
  });
});

describe('API keys and webhooks', () => {
  it('shows the full key once, then only prefix and last 4', async () => {
    const c = await call('POST', '/api-keys', { name: 'Billing sync', scopes: ['invoices:read'] });
    expect(c.status).toBe(201);
    expect(c.body.key).toMatch(/^vdk_live_[0-9a-f]{32}$/);
    const list = (await call('GET', '/api-keys')).body;
    expect(JSON.stringify(list)).not.toContain(c.body.key);
    expect(list[0].prefix).toBe(c.body.key.slice(0, 12)); expect(list[0].last4).toBe(c.body.key.slice(-4));
    expect(JSON.stringify((await call('GET', '/store/api-keys')).body)).not.toContain(c.body.key);
    const rv = await call('POST', `/api-keys/${c.body.id}/revoke`);
    expect(rv.body.revoked).toBe(true);
  });
  it('validates name and scopes', async () => {
    expect((await call('POST', '/api-keys', { name: '', scopes: ['invoices:read'] })).status).toBe(422);
    expect((await call('POST', '/api-keys', { name: 'x', scopes: ['bogus'] })).status).toBe(422);
  });
  it('creates a webhook with a one-time secret and simulates a delivery', async () => {
    const w = await call('POST', '/webhooks', { url: 'https://example.test/hook', events: ['payment.received'] });
    expect(w.status).toBe(201); expect(w.body.secret).toMatch(/^whsec_/);
    expect(JSON.stringify((await call('GET', '/webhooks')).body)).not.toContain(w.body.secret);
    const t = await call('POST', `/webhooks/${w.body.id}/test`);
    expect(t.body.simulated).toBe(true); expect(t.body.last_delivery_at).toBeTruthy();
    expect((await call('POST', '/webhooks', { url: 'nope', events: ['payment.received'] })).status).toBe(422);
  });
  it('key creation needs manage', async () => {
    const support = await login('isha@vd.demo');
    expect((await call('POST', '/api-keys', { name: 'x', scopes: ['invoices:read'] }, support)).status).toBe(403);
  });
});
