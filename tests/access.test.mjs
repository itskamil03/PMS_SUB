import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkPasswordPolicy, createDemoServer, DEMO_PASSWORD, diffFields, evaluateIpAccess, ipInCidr, isValidIpOrCidr, parseUserAgent } from '../demo/server.mjs';

let base; let srv; let token;
const call = async (method, path, body, tok = token, headers = {}) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const login = (email, password = DEMO_PASSWORD, headers = {}) => call('POST', '/auth/login', { email, password }, null, headers);

beforeAll(async () => {
  srv = createDemoServer({ quiet: true }).server;
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/api`;
  token = (await login('admin@vd.demo')).body.accessToken;
});
afterAll(() => new Promise((r) => srv.close(r)));

describe('CIDR matching', () => {
  it('matches single addresses and ranges', () => {
    expect(ipInCidr('103.24.56.78', '103.24.56.78')).toBe(true);
    expect(ipInCidr('103.24.56.79', '103.24.56.78')).toBe(false);
    expect(ipInCidr('103.24.56.200', '103.24.56.0/24')).toBe(true);
    expect(ipInCidr('103.24.57.1', '103.24.56.0/24')).toBe(false);
    expect(ipInCidr('10.200.1.1', '10.0.0.0/8')).toBe(true);
    expect(ipInCidr('11.0.0.1', '10.0.0.0/8')).toBe(false);
    expect(ipInCidr('8.8.8.8', '0.0.0.0/0')).toBe(true);
    expect(ipInCidr('::ffff:192.168.1.5', '192.168.1.0/30')).toBe(false);
    expect(ipInCidr('::ffff:192.168.1.2', '192.168.1.0/30')).toBe(true);
  });
  it('validates input', () => {
    for (const ok of ['1.2.3.4', '1.2.3.0/24', '0.0.0.0/0']) expect(isValidIpOrCidr(ok)).toBe(true);
    for (const bad of ['', '1.2.3', '1.2.3.256', '1.2.3.4/33', 'abc', '1.2.3.4/24/1']) expect(isValidIpOrCidr(bad)).toBe(false);
    expect(ipInCidr('1.2.3.4', 'garbage')).toBe(false);
  });
});

describe('IP rule evaluation', () => {
  const rules = [
    { type: 'allow', cidr: '203.0.113.0/24', apply_to: 'all', active: true },
    { type: 'block', cidr: '203.0.113.99', apply_to: 'all', active: true },
    { type: 'allow', cidr: '198.51.100.7', apply_to: 'specific', user_ids: [3], active: true },
    { type: 'block', cidr: '192.0.2.0/24', apply_to: 'all', active: false },
  ];
  const u = { id: 1 };
  it('does nothing unless enforcement is on, and never blocks localhost', () => {
    expect(evaluateIpAccess('8.8.8.8', rules, u, false).allowed).toBe(true);
    for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) expect(evaluateIpAccess(ip, rules, u, true).allowed).toBe(true);
  });
  it('block wins, allow-list denies others, specific rules and inactive rules respected', () => {
    expect(evaluateIpAccess('203.0.113.99', rules, u, true).allowed).toBe(false);
    expect(evaluateIpAccess('203.0.113.5', rules, u, true).allowed).toBe(true);
    expect(evaluateIpAccess('8.8.8.8', rules, u, true).allowed).toBe(false);
    expect(evaluateIpAccess('198.51.100.7', rules, { id: 3 }, true).allowed).toBe(true);
    expect(evaluateIpAccess('198.51.100.7', rules, u, true).allowed).toBe(false);
    expect(evaluateIpAccess('192.0.2.5', [rules[3]], u, true).allowed).toBe(true);
    expect(evaluateIpAccess('8.8.8.8', [], u, true).allowed).toBe(true);
  });
  it('is enforced at login only when the flag is on', async () => {
    const xff = { 'X-Forwarded-For': '192.0.2.45' };
    expect((await login('viewer@vd.demo', DEMO_PASSWORD, xff)).status).toBe(200); // flag off by default
    await call('PUT', '/config/access-policy', { enforce_ip_rules: true });
    const blocked = await login('viewer@vd.demo', DEMO_PASSWORD, xff);
    expect(blocked.status).toBe(403);
    expect((await login('viewer@vd.demo', DEMO_PASSWORD)).status).toBe(200); // localhost still allowed
    expect((await login('viewer@vd.demo', DEMO_PASSWORD, { 'X-Forwarded-For': '203.0.113.10' })).status).toBe(200);
    await call('PUT', '/config/access-policy', { enforce_ip_rules: false });
  });
});

describe('password policy helper', () => {
  const policy = { enforce_password_policy: true, min_length: 10, require_uppercase: true, require_lowercase: true, require_number: true, require_special: true, disallow_weak: true };
  it('lists every problem', () => {
    expect(checkPasswordPolicy('Str0ng!Passw0rd', policy)).toEqual([]);
    expect(checkPasswordPolicy('short', policy).length).toBeGreaterThanOrEqual(4);
    expect(checkPasswordPolicy('alllowercase1!', policy)).toEqual(['Include at least one uppercase letter.']);
    expect(checkPasswordPolicy('password1', { ...policy, min_length: 4, require_uppercase: false, require_special: false })).toEqual(['This password is too common. Choose a less guessable one.']);
  });
  it('is skipped when not enforced', () => {
    expect(checkPasswordPolicy('a', { ...policy, enforce_password_policy: false })).toEqual([]);
  });
  it('is applied by change-password', async () => {
    const t = (await login('support@vd.demo')).body.accessToken;
    const bad = await call('POST', '/auth/change-password', { current_password: DEMO_PASSWORD, password: 'abc' }, t);
    expect(bad.status).toBe(400); expect(bad.body.errors.password.length).toBeGreaterThan(0);
  });
});

describe('failed login lockout and logging', () => {
  it('locks the account after the configured attempts, logs each failure', async () => {
    await call('PUT', '/config/session-policy', { max_attempts: 3, lock_minutes: 10 });
    for (let i = 0; i < 2; i++) expect((await login('billing@vd.demo', 'wrong')).status).toBe(401);
    const third = await login('billing@vd.demo', 'wrong');
    expect(third.status).toBe(429);
    const locked = await login('billing@vd.demo');
    expect(locked.status).toBe(429); expect(locked.body.detail).toMatch(/locked/i);
    const logs = (await call('GET', '/activity-logs')).body;
    const failed = logs.filter((l) => l.action === 'Failed login attempt' && l.user_email === 'billing@vd.demo');
    expect(failed.length).toBe(3);
    expect(failed.every((l) => ['Error', 'Critical'].includes(l.severity))).toBe(true);
    await call('PUT', '/config/session-policy', { max_attempts: 5, lock_minutes: 30 });
  });
});

describe('session timeout', () => {
  it('rejects a token after the inactivity window', async () => {
    await call('PUT', '/config/session-policy', { inactivity_minutes: 0.001 });
    const t = (await login('dev@vd.demo')).body.accessToken;
    await new Promise((r) => setTimeout(r, 120));
    const r = await call('GET', '/auth/me', null, t);
    expect(r.status).toBe(401); expect(r.body.detail).toMatch(/expired/i);
    await call('PUT', '/config/session-policy', { inactivity_minutes: 30 });
  });
  it('single-session policy ends the previous session', async () => {
    const a = (await login('rhea@vd.demo')).body.accessToken;
    const b = (await login('rhea@vd.demo')).body.accessToken;
    expect((await call('GET', '/auth/me', null, a)).status).toBe(401);
    expect((await call('GET', '/auth/me', null, b)).status).toBe(200);
  });
});

describe('activity log fields', () => {
  it('stores role, module, severity, company, ip, browser and changes', async () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    const t = (await login('admin@vd.demo', DEMO_PASSWORD, { 'User-Agent': ua, 'X-Forwarded-For': '203.0.113.10' })).body.accessToken;
    const r = await call('PATCH', '/companies/1', { city: 'Ranchi' }, t, { 'User-Agent': ua, 'X-Forwarded-For': '203.0.113.10' });
    expect(r.status).toBe(200);
    const log = (await call('GET', '/activity-logs', null, t)).body.find((l) => l.action === 'Updated company');
    expect(log).toMatchObject({ role: 'Super Admin', module: 'Companies', severity: 'Info', company: 'Khetan Group Pvt. Ltd.', ip: '203.0.113.10', browser: 'Google Chrome 120', os: 'Windows', device: 'Desktop', action_type: 'Update' });
    expect(log.changes).toEqual([{ field: 'City', from: 'Jamshedpur', to: 'Ranchi' }]);
    expect(log.plan_name).toBeTruthy(); expect(log.licence_key).toMatch(/^VD-PM-/);
    expect(log.code).toMatch(/^ACT-\d{8}-\d{5}$/);
  });
  it('parses user agents and diffs', () => {
    expect(parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15').summary).toBe('Safari 17 on macOS');
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36 Edg/120.0').browser).toBe('Microsoft Edge 120');
    expect(diffFields({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual([{ field: 'B', from: 2, to: 3 }]);
  });
});
