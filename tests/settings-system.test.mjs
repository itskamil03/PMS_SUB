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

describe('usage documents_count', () => {
  it('is returned for every company and comes from the seeded demo document counts', async () => {
    const { status, body } = await call('GET', '/usage');
    expect(status).toBe(200);
    expect(body.length).toBeGreaterThan(0);
    for (const u of body) expect(typeof u.documents_count).toBe('number');
    const cfg = (await call('GET', '/config/usage-documents')).body;
    expect(cfg.demo).toBe(true);
    for (const u of body) expect(u.documents_count).toBe(cfg.by_company[u.company] ?? 0);
    expect(body.some((u) => u.documents_count > 0)).toBe(true);
  });
});

describe('system, white-label and user defaults documents', () => {
  it('system-config round-trips and keeps untouched keys', async () => {
    const before = (await call('GET', '/config/system-config')).body;
    expect(before.currency).toBe('INR');
    const put = await call('PUT', '/config/system-config', { date_format: 'YYYY-MM-DD', time_format: '24h' });
    expect(put.status).toBe(200);
    const after = (await call('GET', '/config/system-config')).body;
    expect(after.date_format).toBe('YYYY-MM-DD');
    expect(after.currency).toBe('INR');
  });
  it('white-label is seeded and editable', async () => {
    const r = await call('PUT', '/config/white-label', { brand_name: 'Acme Subscriptions' });
    expect(r.body.brand_name).toBe('Acme Subscriptions');
    expect(r.body).toHaveProperty('login_title');
  });
  it('user-defaults has a default role that exists and is guarded by the admin module', async () => {
    const d = (await call('GET', '/config/user-defaults')).body;
    const roles = (await call('GET', '/roles')).body;
    expect(roles.some((x) => x.id === d.default_role)).toBe(true);
    const viewer = await login('viewer@vd.demo');
    expect((await call('PUT', '/config/user-defaults', { default_2fa: true }, viewer)).status).toBe(403);
    expect((await call('PUT', '/config/user-defaults', { default_2fa: true })).body.default_2fa).toBe(true);
  });
});

describe('notification templates keep their original text', () => {
  it('every seeded template has default_subject and default_body equal to what was seeded', async () => {
    const rows = (await call('GET', '/store/notification-templates')).body;
    expect(rows.length).toBeGreaterThan(0);
    for (const t of rows) { expect(t.default_subject).toBe(t.subject); expect(t.default_body).toBe(t.body); }
  });
});
