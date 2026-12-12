import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDemoServer, DEMO_PASSWORD } from '../demo/server.mjs';
import { accountExpired, assignedCompanyIds, isBusinessTime, maskSensitive, passwordStatus, policiesFor } from '../demo/enforcement.mjs';

let base; let srv; let admin;
const call = async (method, path, body, tok = admin) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = (email, password = DEMO_PASSWORD) => call('POST', '/auth/login', { email, password }, null);
const tokenOf = async (email) => (await login(email)).body.accessToken;
const ALL_DAYS = { start: '00:00', end: '24:00', days: [0, 1, 2, 3, 4, 5, 6] };
const NO_DAYS = { start: '00:00', end: '24:00', days: [] };

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  admin = await tokenOf('admin@vd.demo');
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('pure rules', () => {
  const now = new Date('2026-06-10T12:00:00Z');
  it('computes password expiry, warning and forced change', () => {
    const pol = { enforce_password_policy: true, expiry_days: 90, password_warning_days: 14 };
    const at = (d) => new Date(now.getTime() - d * 86400000).toISOString();
    expect(passwordStatus({ password_changed_at: at(10) }, pol, now)).toMatchObject({ must_change: false, expires_in_days: 80, warn: false });
    expect(passwordStatus({ password_changed_at: at(80) }, pol, now)).toMatchObject({ must_change: false, expires_in_days: 10, warn: true });
    expect(passwordStatus({ password_changed_at: at(91) }, pol, now)).toMatchObject({ must_change: true, reason: 'expired' });
    expect(passwordStatus({ password_changed_at: at(1), force_password_change: true }, pol, now)).toMatchObject({ must_change: true, reason: 'forced' });
    expect(passwordStatus({ password_changed_at: at(500) }, { ...pol, expiry_days: 0 }, now).must_change).toBe(false);
    expect(passwordStatus({ password_changed_at: at(500) }, { ...pol, enforce_password_policy: false }, now).must_change).toBe(false);
  });
  it('account expiry is inclusive of the last day', () => {
    expect(accountExpired({ login_expiry: '2026-06-10' }, now)).toBe(false);
    expect(accountExpired({ login_expiry: '2026-06-09' }, now)).toBe(true);
    expect(accountExpired({ login_expiry: '' }, now)).toBe(false);
  });
  it('business hours use days and the time window', () => {
    const wed10 = new Date(2026, 5, 10, 10, 0); const wed20 = new Date(2026, 5, 10, 20, 0); const sun10 = new Date(2026, 5, 14, 10, 0);
    const h = { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] };
    expect(isBusinessTime(wed10, h)).toBe(true); expect(isBusinessTime(wed20, h)).toBe(false); expect(isBusinessTime(sun10, h)).toBe(false);
  });
  it('selects policies by user / role and masks values', () => {
    const rows = [{ id: 1, active: true, apply_to: 'all', rules: [] }, { id: 2, active: true, apply_to: 'users', targets: [5] }, { id: 3, active: true, apply_to: 'roles', targets: [3] }, { id: 4, active: false, apply_to: 'all' }, { id: 5, active: true, apply_to: 'companies', targets: [1] }];
    expect(policiesFor({ id: 5, role: 3 }, rows).map((p) => p.id)).toEqual([1, 2, 3]);
    expect(policiesFor({ id: 6, role: 1 }, rows).map((p) => p.id)).toEqual([1]);
    expect(maskSensitive({ pan: 'AABCV1234K', name: 'x', list: [{ gstin: '20AABCV1234K1Z3' }] })).toEqual({ pan: '******234K', name: 'x', list: [{ gstin: '******K1Z3' }] });
    expect([...assignedCompanyIds(5, [{ user_id: 5, company_id: 4, active: true, valid_from: '2000-01-01', valid_to: '' }, { user_id: 5, company_id: 9, active: true, valid_to: '2000-01-02' }, { user_id: 6, company_id: 1 }])]).toEqual([4]);
  });
});

describe('password expiry and forced change', () => {
  it('warns before expiry, then limits the session until the password is changed', async () => {
    const first = await login('tanvi@vd.demo'); // password is 85 days old, policy 90 days, warning 14 days
    expect(first.status).toBe(200);
    expect(first.body.must_change_password).toBe(false);
    expect(first.body.user.password_expires_in_days).toBe(5);
    expect(first.body.user.password_expiry_warning).toBe(true);
    expect((await call('GET', '/auth/me', null, first.body.accessToken)).body.password_expires_in_days).toBe(5);

    await call('PUT', '/config/session-policy', { expiry_days: 30 }); // now the 85 day old password has expired
    const t = (await login('tanvi@vd.demo')).body;
    expect(t.must_change_password).toBe(true); expect(t.user.password_change_reason).toBe('expired');
    const blocked = await call('GET', '/companies', null, t.accessToken);
    expect(blocked.status).toBe(403); expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await call('GET', '/auth/me', null, t.accessToken)).status).toBe(200);
    expect((await call('POST', '/auth/change-password', { current_password: DEMO_PASSWORD, password: 'abc' }, t.accessToken)).status).toBe(400); // policy still applies
    expect((await call('POST', '/auth/change-password', { current_password: DEMO_PASSWORD, password: 'Fresh#Pass9' }, t.accessToken)).status).toBe(200);
    const me = (await call('GET', '/auth/me', null, t.accessToken)).body;
    expect(me.must_change_password).toBe(false); expect(me.password_expires_in_days).toBe(30);
    expect((await call('GET', '/companies', null, t.accessToken)).status).toBe(200);
    await call('PUT', '/config/session-policy', { expiry_days: 90 });
  });
  it('forced change applies to new users and admin resets, and logout stays allowed', async () => {
    const created = await call('POST', '/admin-users', { name: 'New Person', email: 'new.person@vd.demo', role: 4, password: 'Temp#Pass12', force_password_change: true });
    expect(created.status).toBe(201);
    const t = (await login('new.person@vd.demo', 'Temp#Pass12')).body;
    expect(t.must_change_password).toBe(true);
    expect((await call('GET', '/invoices', null, t.accessToken)).body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await call('POST', '/auth/logout', null, t.accessToken)).status).toBe(200);
    await call('POST', `/admin-users/${created.body.id}/reset-password`, { password: 'Other#Pass34' });
    expect((await login('new.person@vd.demo', 'Other#Pass34')).body.must_change_password).toBe(true);
  });
  it('refuses sign-in after the account expiry date', async () => {
    await call('PATCH', '/admin-users/7', { login_expiry: '2020-01-01' });
    const r = await login('isha@vd.demo');
    expect(r.status).toBe(403); expect(r.body.detail).toMatch(/expired on 2020-01-01/);
    await call('PATCH', '/admin-users/7', { login_expiry: '' });
    expect((await login('isha@vd.demo')).status).toBe(200);
  });
});

describe('session policy side effects', () => {
  it('ends sessions when a role changes and logs a simulated lockout e-mail', async () => {
    const sup = await tokenOf('support@vd.demo');
    expect((await call('GET', '/auth/me', null, sup)).status).toBe(200);
    const role = (await call('GET', '/roles')).body.find((x) => x.id === 3);
    expect((await call('PATCH', '/roles/3', { permissions: { ...role.permissions, usage: { view: true, add: false, edit: false, delete: false, manage: false } } })).status).toBe(200);
    expect((await call('GET', '/auth/me', null, sup)).status).toBe(401);
    await call('PUT', '/config/session-policy', { max_attempts: 2 });
    await login('tanvi@vd.demo', 'wrong'); await login('tanvi@vd.demo', 'wrong');
    expect((await call('GET', '/activity-logs')).body.some((l) => l.action === 'Sent lockout e-mail (simulated)')).toBe(true);
    await call('PUT', '/config/session-policy', { max_attempts: 5 });
  });
});

describe('access policy rules', () => {
  const patch = (id, body) => call('PATCH', `/store/access-policies/${id}`, body);
  it('restrict_billing blocks invoices and payments for the selected user only', async () => {
    await patch(1, { targets: [4] });
    const v = await tokenOf('viewer@vd.demo');
    const r = await call('GET', '/invoices', null, v);
    expect(r.status).toBe(403); expect(r.body.code).toBe('ACCESS_POLICY');
    expect((await call('GET', '/payments', null, v)).status).toBe(403);
    expect((await call('GET', '/companies', null, v)).status).toBe(200);
    expect((await call('GET', '/invoices')).status).toBe(200);
    await patch(1, { active: false });
    expect((await call('GET', '/invoices', null, v)).status).toBe(200);
  });
  it('assigned_companies_only filters lists and denies other companies; mask_sensitive masks PAN / GSTIN', async () => {
    const m = await tokenOf('rhea@vd.demo'); // Manager: assigned companies 4 and 5, masked
    const list = (await call('GET', '/companies', null, m)).body;
    expect(list.map((c) => c.id).sort()).toEqual([4, 5]);
    expect(list[0].pan).toMatch(/^\*+/); expect(list[0].gstin).toMatch(/^\*+/);
    expect((await call('GET', '/companies/1', null, m)).body.code).toBe('COMPANY_NOT_ASSIGNED');
    expect((await call('GET', '/subscriptions', null, m)).body.every((s) => [4, 5].includes(s.company))).toBe(true);
    const full = (await call('GET', '/companies')).body;
    expect(full).toHaveLength(7); expect(full[0].pan).toMatch(/^AAACK/);
  });
  it('require_2fa denies billing to users without 2FA enabled', async () => {
    const b = await tokenOf('billing@vd.demo');
    expect((await call('GET', '/invoices', null, b)).status).toBe(200); // 2FA is Enabled for this user
    await call('PATCH', '/store/two-factor-users/2', { status: 'Disabled' });
    const r = await call('GET', '/invoices', null, b);
    expect(r.status).toBe(403); expect(r.body.code).toBe('TWO_FACTOR_REQUIRED');
    await call('PATCH', '/store/two-factor-users/2', { status: 'Enabled' });
    expect((await call('GET', '/invoices', null, b)).status).toBe(200);
  });
  it('business_hours_login blocks sign-in outside business hours (Super Admin exempt)', async () => {
    await patch(5, { active: true, targets: [4] });
    await call('PUT', '/config/access-hours', NO_DAYS);
    const r = await login('viewer@vd.demo');
    expect(r.status).toBe(403); expect(r.body.detail).toMatch(/business hours/i);
    const again = await login('admin@vd.demo'); expect(again.status).toBe(200); admin = again.body.accessToken; // single-session policy: the old token ended
    await call('PUT', '/config/access-hours', ALL_DAYS);
    expect((await login('viewer@vd.demo')).status).toBe(200);
    await patch(5, { active: false });
  });
  it('no_delete_off_hours blocks deletes outside business hours (Super Admin exempt)', async () => {
    await patch(6, { active: true });
    const m = await tokenOf('dev@vd.demo'); // Manager: may delete notifications
    await call('PUT', '/config/access-hours', NO_DAYS);
    const r = await call('DELETE', '/store/notifications/1', null, m);
    expect(r.status).toBe(403); expect(r.body.code).toBe('OUTSIDE_BUSINESS_HOURS');
    await call('PUT', '/config/access-hours', ALL_DAYS);
    expect((await call('DELETE', '/store/notifications/1', null, m)).status).toBe(200);
    await call('PUT', '/config/access-hours', NO_DAYS);
    expect((await call('DELETE', '/store/notifications/2')).status).toBe(200);
    await patch(6, { active: false });
  });
});
