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

const co = (o) => ({ name: 'Acme', contact_name: 'A B', email: `a${Math.random()}@x.test`, phone: '+91 9876543210', ...o });

describe('company ID and plan copies', () => {
  it('auto-generates a company ID and accepts a unique custom one', async () => {
    const a = await call('POST', '/companies', co({}));
    expect(a.status).toBe(201); expect(a.body.code).toMatch(/^VD-\d{5}$/);
    const b = await call('POST', '/companies', co({ code: 'acme-001' }));
    expect(b.status).toBe(201); expect(b.body.code).toBe('ACME-001');
  });
  it('rejects a duplicate or malformed custom ID', async () => {
    expect((await call('POST', '/companies', co({ code: 'ACME-001' }))).status).toBe(400);
    expect((await call('POST', '/companies', co({ code: 'a b' }))).status).toBe(400);
  });
  it('plans carry created_at and can be created as copies', async () => {
    const plans = (await call('GET', '/plans')).body;
    expect(plans.every((p) => p.created_at)).toBe(true);
    const { id, companies, ...rest } = plans[0]; // eslint-disable-line no-unused-vars
    const c = await call('POST', '/plans', { ...rest, name: 'Basic (Copy)', code: 'BAS-COPY' });
    expect(c.status).toBe(201); expect(c.body.created_at).toBeTruthy(); expect(c.body.id).not.toBe(plans[0].id);
  });
});
