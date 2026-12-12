import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let tok;
const call = async (method, path, body) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  const r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@vd.demo', password: DEMO_PASSWORD }) });
  tok = (await r.json()).accessToken;
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('2FA recovery codes and reset', () => {
  it('generates 8 one-time codes shown once, then resets the user to Not set up', async () => {
    const gen = await call('POST', '/two-factor/recovery-codes/2');
    expect(gen.status).toBe(200);
    expect(gen.body.codes).toHaveLength(8);
    expect(new Set(gen.body.codes).size).toBe(8);
    expect((await call('GET', '/two-factor/recovery-codes')).body['2']).toBe(8);
    expect(JSON.stringify((await call('GET', '/store/two-factor-users')).body)).not.toContain(gen.body.codes[0]);
    const reset = await call('POST', '/two-factor/reset', { user_id: 2 });
    expect(reset.body.status).toBe('Not set up');
    expect((await call('GET', '/two-factor/recovery-codes')).body['2']).toBeUndefined();
    expect((await call('POST', '/two-factor/recovery-codes/9999')).status).toBe(404);
  });
});
