/**
 * Đăng nhập và tìm nhân viên theo mã: khớp chính xác, không phân biệt hoa thường; "_", "%" và "\" là ký tự thường.
 * Real Express app, real login/JWT/sessions/roles, real PostgreSQL (only the Firebase token check is answered locally).
 * Before: Prisma's `equals` + `mode: 'insensitive'` is sent as ILIKE, so "_" matched any one character and "%" any run.
 * Proves: a name or employee code with "_", "%" or "\" logs in as exactly that account, in any letter case; two accounts
 * that differ only where the wildcard sits never swap; "%"/"_" probes and a trailing "\" are refused exactly like a wrong
 * password (401, never 200 or 500); an identifier that fits two accounts is refused instead of picking one; one account
 * matched by both its name and its code still logs in; a disabled account still gets its 403; the token is still a
 * 365-day JWT with its AuthSession. A salary slip saved by employee code lands on exactly that employee of that
 * organisation; a "%"/"_" code finds nobody; a code shared by two active employees is refused. Self-registration
 * refuses only an email that really exists (any letter case).
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/login-exact-match-http.test.ts
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
process.env.NODE_ENV = 'development';
process.env.RATE_LIMIT_API = '100000';
process.env.AUTH_SESSIONS_ENABLED = 'true';
process.env.SELF_REGISTRATION_ENABLED = 'true';
process.env.FIREBASE_AUTH_PROJECT_ID = 'p0test-local';

// Self-registration verifies a Firebase ID token with Google; here the token is looked up in this table instead.
const identities = new Map<string, { uid: string; email: string; fullName: string | null }>();
const firebaseModule = require.resolve('../src/services/FirebaseIdentity');
require.cache[firebaseModule] = {
  id: firebaseModule, filename: firebaseModule, loaded: true, children: [], paths: [],
  exports: {
    verifyFirebaseIdentity: async (idToken: string) => {
      const identity = identities.get(idToken);
      if (!identity) throw new Error('VERIFIED_EMAIL_REQUIRED');
      return identity;
    },
  },
} as any;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `LG-${randomUUID().slice(0, 12)}`;
const OTHER_PASSWORD = `LO-${randomUUID().slice(0, 12)}`;
const REFUSED = { error: 'Invalid username or password' };

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(method: string, path: string, body?: unknown, token?: string) {
  const r = await fetch(root() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const login = (username: string, password = PASSWORD) => call('POST', '/auth/login', { username, password });
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

async function main() {
  const tag = randomUUID().slice(0, 8);
  const TAG = tag.toUpperCase();
  const [hash, otherHash] = await Promise.all([bcrypt.hash(PASSWORD, 10), bcrypt.hash(OTHER_PASSWORD, 10)]);
  const org = await db.organization.create({ data: { name: `lg-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `lgb-${tag}` } });
  const employeeRole = await roleRow('EMPLOYEE');
  const accountantRole = await roleRow('ACCOUNTANT');
  const mk = (username: string, employeeCode: string | null, extra: Record<string, unknown> = {}) => db.user.create({ data: {
    username, employeeCode, password: hash, organizationId: org.id, role: 'EMPLOYEE', roleId: employeeRole.id, fullName: `Tên ${username}`, ...extra,
  } });

  // The look-alike goes in first: under ILIKE it was the row a "_" or "%" login could land on.
  const lookalike = await mk(`lgx${tag}`, `ECX${TAG}`);
  const under = await mk(`lg_${tag}`, `EC_${TAG}`);
  const percent = await mk(`lg%${tag}`, `ECP${TAG}`);
  const backslash = await mk(`lg\\${tag}`, null);
  const both = await mk(`nv${tag}`, `NV${TAG}`);
  await mk(`off_${tag}`, `OFF_${TAG}`, { isActive: false });
  // One account's name is another account's employee code; two organisations use the same employee code.
  const amb1 = await mk(`am${tag}`, `AMA${TAG}`);
  const amb2 = await mk(`amb${tag}`, `AM${TAG}`, { organizationId: orgB.id });
  const dupA = await mk(`dua${tag}`, `DU${TAG}`);
  const dupB = await mk(`dub${tag}`, `DU${TAG}`, { organizationId: orgB.id, password: otherHash });

  await test('A name with "_" logs in as exactly that account, in any letter case; the look-alike keeps its own login', async () => {
    for (const typed of [`lg_${tag}`, `LG_${TAG}`, `Lg_${tag}`]) {
      const r = await login(typed);
      assert.equal(r.status, 200, `${typed}: ${JSON.stringify(r.json)}`);
      assert.equal(r.json.user.id, under.id, typed);
    }
    const r = await login(`LGX${TAG}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.user.id, lookalike.id);
  });

  await test('A name with "%" or "\\" logs in as exactly that account', async () => {
    const p = await login(`LG%${TAG}`);
    assert.equal(p.status, 200, JSON.stringify(p.json));
    assert.equal(p.json.user.id, percent.id);
    const b = await login(`lg\\${tag}`);
    assert.equal(b.status, 200, JSON.stringify(b.json));
    assert.equal(b.json.user.id, backslash.id);
  });

  await test('"%" and "_" are not wildcards: probes that fit other accounts, and a trailing "\\", are refused like a wrong password', async () => {
    const wrong = await login(`lg_${tag}`, 'not-the-password');
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.json, REFUSED);
    // `lg\` starts real names: under ILIKE a trailing escape over a longer name was a database error (500).
    for (const probe of [`%${tag}`, `l__${tag}`, `ec%${tag}`, `lg%`, '%', 'lg\\']) {
      const r = await login(probe);
      assert.equal(r.status, 401, `${probe}: ${r.status} ${JSON.stringify(r.json)}`);
      assert.deepEqual(r.json, REFUSED, probe);
    }
  });

  await test('An employee code logs in (any letter case, "_" included); one account matched by both its name and its code still logs in', async () => {
    const c = await login(`ec_${tag}`);
    assert.equal(c.status, 200, JSON.stringify(c.json));
    assert.equal(c.json.user.id, under.id);
    const x = await login(`ecx${tag}`);
    assert.equal(x.json.user.id, lookalike.id);
    for (const typed of [`NV${TAG}`, `nv${tag}`]) {
      const r = await login(typed);
      assert.equal(r.status, 200, `${typed}: ${JSON.stringify(r.json)}`);
      assert.equal(r.json.user.id, both.id, typed);
    }
  });

  await test('An identifier that fits two accounts is refused like a wrong password, whichever password is typed', async () => {
    for (const [typed, password] of [[`am${tag}`, PASSWORD], [`AM${TAG}`, PASSWORD], [`du${tag}`, PASSWORD], [`DU${TAG}`, OTHER_PASSWORD]]) {
      const r = await login(typed, password);
      assert.equal(r.status, 401, `${typed}: ${r.status} ${JSON.stringify(r.json)}`);
      assert.deepEqual(r.json, REFUSED, typed);
    }
    // each of them still logs in with an identifier only they have
    assert.equal((await login(`ama${tag}`)).json.user.id, amb1.id);
    assert.equal((await login(`amb${tag}`)).json.user.id, amb2.id);
    assert.equal((await login(`dua${tag}`)).json.user.id, dupA.id);
    assert.equal((await login(`dub${tag}`, OTHER_PASSWORD)).json.user.id, dupB.id);
  });

  await test('A disabled account still gets the existing 403, by name or by code', async () => {
    for (const typed of [`off_${tag}`, `OFF_${TAG}`]) {
      const r = await login(typed);
      assert.equal(r.status, 403, typed);
      assert.deepEqual(r.json, { error: 'Account has been disabled. Please contact your administrator.' });
    }
  });

  await test('The token is still a 365-day JWT for that account, with its AuthSession, and /auth/me answers for it', async () => {
    const r = await login(`LG_${TAG}`);
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.json).sort(), ['token', 'user']);
    assert.equal(r.json.user.username, `lg_${tag}`);
    const claims = JSON.parse(Buffer.from(r.json.token.split('.')[1], 'base64url').toString('utf8'));
    assert.equal(claims.userId, under.id);
    assert.equal(claims.exp - claims.iat, 365 * 24 * 3600);
    const session = await db.authSession.findUnique({ where: { tokenHash: createHash('sha256').update(r.json.token).digest('hex') } });
    assert.ok(session, 'AuthSession row');
    assert.equal(session.userId, under.id);
    assert.equal(session.organizationId, org.id);
    const me = await call('GET', '/auth/me', undefined, r.json.token);
    assert.equal(me.status, 200, JSON.stringify(me.json));
    assert.equal(me.json.user.id, under.id);
  });

  // ---- salary slip saved by employee code (PayrollService.saveSalarySlip)
  const acct = await mk(`acct${tag}`, `KT${TAG}`, { role: 'ACCOUNTANT', roleId: accountantRole.id });
  const acctB = await mk(`acctb${tag}`, `KTB${TAG}`, { role: 'ACCOUNTANT', roleId: accountantRole.id, organizationId: orgB.id });
  await mk(`pl2${tag}`, `PLX${TAG}`); // look-alike first, as above
  const e1 = await mk(`pl1${tag}`, `PL_${TAG}`);
  const eB = await mk(`plb${tag}`, `PL_${TAG}`, { organizationId: orgB.id });
  await mk(`dp1${tag}`, `DP${TAG}`);
  await mk(`dp2${tag}`, `DP${TAG}`);
  await mk(`dq1${tag}`, `DQ${TAG}`, { isActive: false });
  const d4 = await mk(`dq2${tag}`, `DQ${TAG}`);
  const period = await db.payrollPeriod.create({ data: { organizationId: org.id, name: `Kỳ thử mã ${tag}`, month: 10, year: 2026, createdById: acct.id } });
  const periodB = await db.payrollPeriod.create({ data: { organizationId: orgB.id, name: `Kỳ thử mã B ${tag}`, month: 10, year: 2026, createdById: acctB.id } });
  const token = async (username: string) => {
    const r = await login(username);
    assert.equal(r.status, 200, `login ${username}`);
    return r.json.token as string;
  };
  const [acctToken, acctBToken, employeeToken] = [await token(`acct${tag}`), await token(`acctb${tag}`), await token(`lg_${tag}`)];
  const save = (who: string, periodId: string, employeeCode: string) => call('POST', `/admin/payroll/periods/${periodId}/salary-slips`,
    { employeeCode, items: [{ name: 'Lương cơ bản', group: 'INCOME', amount: 5_000_000 }] }, who);
  const slipOwners = async (periodId: string) => (await db.payrollSlip.findMany({ where: { periodId }, select: { userId: true } })).map((s: any) => s.userId).sort();

  await test('A salary slip saved by employee code lands on exactly that employee of this organisation ("_" and any letter case)', async () => {
    const first = await save(acctToken, period.id, `pl_${tag}`);
    assert.equal(first.status, 200, JSON.stringify(first.json));
    const again = await save(acctToken, period.id, `PL_${TAG}`);
    assert.equal(again.status, 200, JSON.stringify(again.json));
    assert.deepEqual(await slipOwners(period.id), [e1.id], 'one slip, for the employee whose code it is, not the look-alike PLX or the other organisation');
    const other = await save(acctBToken, periodB.id, `PL_${TAG}`);
    assert.equal(other.status, 200, JSON.stringify(other.json));
    assert.deepEqual(await slipOwners(periodB.id), [eB.id]);
    assert.deepEqual(await slipOwners(period.id), [e1.id]);
  });

  await test('A "%" or "_" code finds nobody, a code shared by two active employees is refused, a disabled holder is ignored', async () => {
    for (const code of ['PL%', `P_X${TAG}`, '%']) {
      const r = await save(acctToken, period.id, code);
      assert.equal(r.status, 400, `${code}: ${r.status} ${JSON.stringify(r.json)}`);
      assert.equal(r.json.error, `Không tìm thấy nhân viên đang hoạt động với mã '${code}'`);
    }
    const shared = await save(acctToken, period.id, `dp${tag}`);
    assert.equal(shared.status, 400, JSON.stringify(shared.json));
    assert.equal(shared.json.error, `Mã nhân viên 'dp${tag}' đang dùng cho nhiều nhân viên đang hoạt động; sửa mã trùng rồi lưu lại`);
    assert.deepEqual(await slipOwners(period.id), [e1.id], 'nothing was saved for a wildcard or a shared code');
    const active = await save(acctToken, period.id, `DQ${TAG}`);
    assert.equal(active.status, 200, JSON.stringify(active.json));
    assert.deepEqual(await slipOwners(period.id), [e1.id, d4.id].sort(), 'the active DQ holder only; the shared DP holders and the disabled DQ holder have none');
    const employee = await save(employeeToken, period.id, `pl_${tag}`);
    assert.equal(employee.status, 403, 'an employee cannot save salary slips');
  });

  await test('Self-registration refuses only an email that really exists (any letter case); "_" and "%" in a new email are plain', async () => {
    const selfRole = await db.role.create({ data: { name: 'EMPLOYEE', isSystem: true, organizationId: org.id } });
    process.env.SELF_REGISTRATION_ORGANIZATION_ID = org.id;
    process.env.SELF_REGISTRATION_ROLE_ID = selfRole.id;
    await mk(`mx${tag}`, null, { email: `abxcd.${tag}@example.com` });
    await mk(`md${tag}`, null, { email: `Dup.${tag}@Example.com` });
    const exchange = (email: string) => {
      const idToken = `p0test-${randomUUID()}-${randomUUID()}`;
      identities.set(idToken, { uid: `uid-${randomUUID()}`, email, fullName: 'Người tự đăng ký' });
      return call('POST', '/auth/mobile-identity', { idToken });
    };
    for (const email of [`ab_cd.${tag}@example.com`, `%.${tag}@example.com`]) {
      const r = await exchange(email);
      assert.equal(r.status, 200, `${email}: ${r.status} ${JSON.stringify(r.json)}`);
      assert.ok(r.json.token);
      assert.equal((await db.user.findUnique({ where: { id: r.json.user.id } })).email, email);
    }
    const dup = await exchange(`dup.${tag}@example.com`);
    assert.equal(dup.status, 409, JSON.stringify(dup.json));
    assert.deepEqual(dup.json, { error: 'Email đã có tài khoản. Vui lòng dùng tài khoản hiện có và liên hệ IT để liên kết.' });
  });
}

main()
  .catch((error) => { console.error(error); results.push(['main', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (login exact match; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
