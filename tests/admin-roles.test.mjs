import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = async (email, password = DEMO_PASSWORD) => (await call('POST', '/auth/login', { email, password }, null)).body.accessToken;

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = await login('admin@vd.demo');
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('roles: manage flag', () => {
  it('stores and returns the manage flag, and normalises every module', async () => {
    const perms = { billing: { view: true, add: true, manage: true }, companies: { view: true } };
    const created = await call('POST', '/roles', { name: 'Finance Lead', description: 'x', permissions: perms, restrict_billing: true });
    expect(created.status).toBe(201);
    expect(created.body.permissions.billing).toEqual({ view: true, add: true, edit: false, delete: false, manage: true });
    expect(created.body.permissions.settings.manage).toBe(false);
    expect(created.body.restrict_billing).toBe(true);
    const patched = await call('PATCH', `/roles/${created.body.id}`, { permissions: { ...created.body.permissions, companies: { view: true, add: false, edit: false, delete: false, manage: true } } });
    expect(patched.body.permissions.companies.manage).toBe(true);
    expect((await call('POST', '/roles', { name: 'finance lead' })).status).toBe(400);
  });
  it('seeds Manager and an inactive read-only Auditor role', async () => {
    const roles = (await call('GET', '/roles')).body;
    expect(roles.find((r) => r.name === 'Manager')).toBeTruthy();
    const auditor = roles.find((r) => r.name === 'Auditor');
    expect(auditor.active).toBe(false);
    expect(Object.values(auditor.permissions).every((p) => p.view && !p.add && !p.edit && !p.delete && !p.manage)).toBe(true);
  });
  it('keeps Super Admin at full access', async () => {
    const sa = (await call('GET', '/roles')).body.find((r) => r.name === 'Super Admin');
    expect(sa.permissions.admin.manage).toBe(true);
    expect((await call('PATCH', `/roles/${sa.id}`, { permissions: { ...sa.permissions, billing: { view: true, add: false, edit: false, delete: false, manage: false } } })).status).toBe(400);
    expect((await call('PATCH', `/roles/${sa.id}`, { active: false })).status).toBe(400);
  });
});

describe('roles: delete guard', () => {
  it('refuses to delete a role in use, a system role, and allows an unused one', async () => {
    const roles = (await call('GET', '/roles')).body;
    const support = roles.find((r) => r.name === 'Support');
    expect(support.users).toBeGreaterThan(0);
    const inUse = await call('DELETE', `/roles/${support.id}`);
    expect(inUse.status).toBe(400);
    expect(inUse.body.detail).toMatch(/assigned to/);
    expect((await call('DELETE', `/roles/${roles.find((r) => r.name === 'Super Admin').id}`)).status).toBe(400);
    const sys = await call('POST', '/roles', { name: 'Platform Owner', system: true });
    expect((await call('DELETE', `/roles/${sys.body.id}`)).status).toBe(400);
    const tmp = await call('POST', '/roles', { name: 'Temp role' });
    expect((await call('DELETE', `/roles/${tmp.body.id}`)).status).toBe(200);
    expect((await call('GET', '/roles')).body.some((r) => r.id === tmp.body.id)).toBe(false);
  });
});

describe('admin users: reset password', () => {
  it('lets only a Super Admin set a new password (min 8) and the user can sign in with it', async () => {
    const users = (await call('GET', '/admin-users')).body;
    const target = users.find((u) => u.email === 'viewer@vd.demo');
    expect(target.password).toBeUndefined();
    expect((await call('POST', `/admin-users/${target.id}/reset-password`, { password: 'short' })).status).toBe(400);
    const billing = await login('billing@vd.demo');
    expect((await call('POST', `/admin-users/${target.id}/reset-password`, { password: 'Another#Pass1' }, billing)).status).toBe(403);
    expect((await call('POST', `/admin-users/${target.id}/reset-password`, { password: 'Another#Pass1' })).status).toBe(200);
    expect(await login('viewer@vd.demo', 'Another#Pass1')).toBeTruthy();
    expect(await login('viewer@vd.demo')).toBeUndefined();
    expect((await call('POST', '/admin-users/9999/reset-password', { password: 'Another#Pass1' })).status).toBe(404);
  });
  it('keeps the existing rules: unique email, own role/status locked, new fields saved', async () => {
    const users = (await call('GET', '/admin-users')).body;
    const me = users.find((u) => u.email === 'admin@vd.demo');
    expect((await call('PATCH', `/admin-users/${me.id}`, { active: false })).status).toBe(400);
    expect((await call('PATCH', `/admin-users/${me.id}`, { email: 'support@vd.demo' })).status).toBe(400);
    const made = await call('POST', '/admin-users', { name: 'Test Person', email: 'test.person@vd.demo', role: 3, password: 'Passw0rd!x', designation: 'Tester', two_factor: true, login_expiry: '2027-06-30' });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ designation: 'Tester', two_factor: true, login_expiry: '2027-06-30', total_logins: 0 });
  });
});
