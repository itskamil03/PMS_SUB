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

describe('notifications demo endpoints', () => {
  it('serves 12 seeded templates and the settings document', async () => {
    expect((await call('GET', '/store/notification-templates')).body).toHaveLength(12);
    expect((await call('GET', '/config/notification-settings')).body.usage_thresholds.first.percent).toBe(80);
  });
  it('simulates a test e-mail and validates the address', async () => {
    expect((await call('POST', '/notifications/test-email', { to: 'x@example.test' })).body.ok).toBe(true);
    expect((await call('POST', '/notifications/test-email', { to: 'nope' })).status).toBe(422);
  });
  it('does not let a read-only role send a test e-mail', async () => {
    const viewer = await login('viewer@vd.demo');
    expect((await call('POST', '/notifications/test-email', { to: 'x@example.test' }, viewer)).status).toBe(403);
  });
});
