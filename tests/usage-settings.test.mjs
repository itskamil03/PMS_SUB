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

describe('usage history seed', () => {
  it('newest month of the aggregate equals current usage', async () => {
    const hist = (await call('GET', '/store/usage-history')).body;
    const usage = (await call('GET', '/usage')).body;
    const agg = hist.filter((h) => h.company === null).sort((a, b) => a.month.localeCompare(b.month));
    expect(agg).toHaveLength(6);
    const last = agg[agg.length - 1];
    expect(last.users).toBe(usage.reduce((a, u) => a + u.users, 0));
    expect(last.projects).toBe(usage.reduce((a, u) => a + u.projects, 0));
    expect(last.storage_gb).toBe(usage.reduce((a, u) => a + u.storage_gb, 0));
  });
  it('is guarded by the usage module', async () => {
    const billing = await login('billing@vd.demo');
    expect((await call('GET', '/store/usage-history', null, billing)).status).toBe(403);
  });
});

describe('report schedules and platform config', () => {
  it('stores a schedule', async () => {
    const r = await call('POST', '/store/report-schedules', { frequency: 'Monthly', email: 'ops@example.test' });
    expect(r.status).toBe(201);
    expect((await call('GET', '/store/report-schedules')).body.some((s) => s.email === 'ops@example.test')).toBe(true);
  });
  it('saves platform fields and branding', async () => {
    const s = (await call('GET', '/settings')).body;
    await call('PUT', '/settings', { platform: { ...s.platform, cin: 'U72200JH2019PTC012345' } });
    expect((await call('GET', '/settings')).body.platform.cin).toBe('U72200JH2019PTC012345');
    expect((await call('PUT', '/config/platform-branding', { primary: '#112233' })).body.primary).toBe('#112233');
  });
});
