/**
 * B116 GĐ3 việc 4: mã hai lớp (TOTP). Không ai bị bật hộ; đã bật thì đăng nhập phải có mã; mỗi mã dùng một lần;
 * mã khôi phục dùng một lần; SUPER_ADMIN, ACCOUNTANT không tự tắt được, chưa bật thì chỉ được nhắc. Prisma là bản giả.
 */
import * as bcrypt from 'bcryptjs';
import { prisma } from '../src/db';
import { login } from '../src/controllers/auth';
import { disableTwoFactor, enableTwoFactor, getTwoFactor, renewRecoveryCodes, resetTwoFactor, setupTwoFactor } from '../src/controllers/twoFactor';
import { base32Decode, base32Encode, hotp, openSecret, sealSecret, stepAt, verifyTotp } from '../src/utils/totp';

jest.mock('../src/db', () => ({ prisma: {
  $queryRaw: jest.fn(), $executeRaw: jest.fn(),
  user: { findUnique: jest.fn(), update: jest.fn() },
  auditLog: { create: jest.fn() },
} }));
jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
jest.mock('../src/services/AuthSessions', () => ({ resolveAuthSession: jest.fn(async () => undefined) }));
jest.mock('../src/services/DeveloperGpsPrivacy', () => ({ gpsCollectionPaused: jest.fn(async () => false) }));

const db = prisma as any;
const PASSWORD = 'right-pass-123';
const mkUser = (role: string) => ({ id: 'u-1', username: 'an.nguyen', password: bcrypt.hashSync(PASSWORD, 4), role, rbacRole: { name: role },
  organizationId: 'org-a', isActive: true, organization: { name: 'Org A' } });
let user = mkUser('EMPLOYEE');
let row: any = null;   // dòng "UserTotp" của u-1 trong bản giả

const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
const settle = () => new Promise((resolve) => setImmediate(resolve));
const audits = () => db.auditLog.create.mock.calls.map((c: any) => c[0].data.action);
const me = () => ({ authUser: { id: 'u-1', organizationId: 'org-a', role: user.role }, ip: '10.0.0.9', get: () => undefined } as any);
const loginReq = (totpCode?: string) => ({ body: { username: 'an.nguyen', password: PASSWORD, ...(totpCode ? { totpCode } : {}) }, ip: '10.0.0.9', get: () => undefined } as any);
const codeAt = (key: string, offset = 0) => hotp(base32Decode(key), stepAt(Date.now()) + offset);

async function turnOn(): Promise<{ key: string; recovery: string[] }> {
  let res = response();
  await setupTwoFactor({ ...me(), body: { password: PASSWORD } }, res);
  const key = res.json.mock.calls[0][0].key.replace(/ /g, '');
  res = response();
  await enableTwoFactor({ ...me(), body: { code: codeAt(key) } }, res);
  return { key, recovery: res.json.mock.calls[0][0].recoveryCodes };
}

beforeAll(() => { process.env.JWT_SECRET = 'two-factor-test-secret'; });
afterAll(() => { delete process.env.JWT_SECRET; });
beforeEach(() => {
  jest.clearAllMocks();
  user = mkUser('EMPLOYEE');
  row = null;
  db.user.findUnique.mockImplementation(async () => user);
  db.auditLog.create.mockResolvedValue({});
  db.$queryRaw.mockImplementation(async (s: TemplateStringsArray) => (s.join('?').includes('"UserTotp"') ? (row ? [{ ...row }] : []) : [{ id: user.id }]));
  db.$executeRaw.mockImplementation(async (s: TemplateStringsArray, ...v: any[]) => {
    const q = s.join('?');
    if (q.includes('INSERT INTO "UserTotp"')) { row = { secret: null, enabledAt: null, lastStep: null, recovery: [], ...row, pendingSecret: v[2], pendingAt: new Date() }; return 1; }
    if (q.includes('"enabledAt" = COALESCE(')) {
      if (!row || row.pendingSecret !== v[3]) return 0;
      row = { ...row, secret: row.pendingSecret, pendingSecret: null, pendingAt: null, enabledAt: row.enabledAt || new Date(), lastStep: v[0], recovery: v[1] }; return 1;
    }
    if (q.includes('"lastStep" IS NULL OR')) { if (row.lastStep !== null && row.lastStep >= v[0]) return 0; row.lastStep = v[0]; return 1; }
    if (q.includes('array_remove')) { if (!row.recovery.includes(v[0])) return 0; row.recovery = row.recovery.filter((h: string) => h !== v[0]); return 1; }
    if (q.includes('DELETE FROM "UserTotp"')) { if (!row) return 0; row = null; return 1; }
    if (q.includes('SET "recovery" =')) { row.recovery = v[0]; return 1; }
    throw new Error('SQL lạ trong bài kiểm: ' + q);
  });
});

test('TOTP đúng chuẩn RFC 6238, mã đã dùng bị từ chối, khoá cất kín mở lại được', () => {
  const rfc = Buffer.from('12345678901234567890');
  expect(hotp(rfc, stepAt(59 * 1000), 8)).toBe('94287082');
  expect(hotp(rfc, stepAt(1111111109 * 1000), 8)).toBe('07081804');
  expect(base32Decode(base32Encode(rfc)).equals(rfc)).toBe(true);
  const now = Date.now();
  const code = hotp(rfc, stepAt(now));
  const step = verifyTotp(rfc, code, now);
  expect(step).toBe(stepAt(now));
  expect(verifyTotp(rfc, code, now, step)).toBeNull();
  expect(verifyTotp(rfc, 'abcdef', now)).toBeNull();
  const sealed = sealSecret(base32Encode(rfc));
  expect(sealed).not.toContain(base32Encode(rfc));
  expect(openSecret(sealed)!.equals(rfc)).toBe(true);
  process.env.JWT_SECRET = 'khac';
  expect(openSecret(sealed)).toBeNull();
  process.env.JWT_SECRET = 'two-factor-test-secret';
});

test('chưa bật: đăng nhập như cũ; mới bấm "Bật" mà chưa nhập mã thì vẫn chưa bật', async () => {
  let res = response();
  await login(loginReq(), res);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String) }));
  expect(res.json.mock.calls[0][0].totpReminder).toBeUndefined();
  res = response();
  await setupTwoFactor({ ...me(), body: { password: 'sai' } }, res);
  expect(res.status).toHaveBeenCalledWith(400);                       // lấy khoá phải có mật khẩu
  expect(row).toBeNull();
  await setupTwoFactor({ ...me(), body: { password: PASSWORD } }, response());
  res = response();
  await login(loginReq(), res);
  expect(res.json.mock.calls[0][0].token).toEqual(expect.any(String));
  res = response();
  await getTwoFactor(me(), res);
  expect(res.json).toHaveBeenCalledWith({ enabled: false, mustKeep: false, recoveryLeft: 0 });
});

test('SUPER_ADMIN, ACCOUNTANT chưa bật: vào được, có lời nhắc', async () => {
  for (const role of ['SUPER_ADMIN', 'ACCOUNTANT']) {
    user = mkUser(role);
    const res = response();
    await login(loginReq(), res);
    expect(res.json.mock.calls[0][0]).toEqual(expect.objectContaining({ token: expect.any(String), totpReminder: true }));
  }
});

test('đã bật: thiếu mã thì hỏi mã, mã đúng thì vào, mã cũ không dùng lại được', async () => {
  const { key, recovery } = await turnOn();
  expect(recovery).toHaveLength(8);
  let res = response();
  await login(loginReq(), res);
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json.mock.calls[0][0].code).toBe('TOTP_REQUIRED');
  res = response();
  await login(loginReq(codeAt(key)), res);           // mã vừa dùng lúc bật
  expect(res.json.mock.calls[0][0].code).toBe('TOTP_INVALID');
  res = response();
  await login(loginReq(codeAt(key, 1)), res);
  expect(res.json.mock.calls[0][0].token).toEqual(expect.any(String));
  await settle();
  expect(audits()).toEqual(['AUTH_TOTP_ENABLE', 'AUTH_TOTP_FAILED', 'AUTH_LOGIN']);
});

test('mã khôi phục vào được một lần, gõ thường hay thiếu gạch đều nhận', async () => {
  const { recovery } = await turnOn();
  let res = response();
  await login(loginReq(recovery[0].toLowerCase().replace('-', '')), res);
  expect(res.json.mock.calls[0][0].token).toEqual(expect.any(String));
  res = response();
  await login(loginReq(recovery[0]), res);
  expect(res.json.mock.calls[0][0].code).toBe('TOTP_INVALID');
  res = response();
  await getTwoFactor(me(), res);
  expect(res.json.mock.calls[0][0].recoveryLeft).toBe(7);
  expect(JSON.stringify(row)).not.toContain(recovery[1]);   // chỉ lưu băm
});

test('lấy bộ mã khôi phục mới: bộ cũ hết dùng được', async () => {
  const { key, recovery } = await turnOn();
  const res = response();
  await renewRecoveryCodes({ ...me(), body: { code: codeAt(key, 1) } }, res);
  const fresh = res.json.mock.calls[0][0].recoveryCodes;
  expect(fresh).toHaveLength(8);
  const out = response();
  await login(loginReq(recovery[2]), out);
  expect(out.json.mock.calls[0][0].code).toBe('TOTP_INVALID');
});

test('SUPER_ADMIN, ACCOUNTANT không tự tắt; vai khác tắt được khi có mật khẩu và mã', async () => {
  for (const role of ['SUPER_ADMIN', 'ACCOUNTANT']) {
    user = mkUser(role);
    const res = response();
    await disableTwoFactor({ ...me(), body: { password: PASSWORD, code: '123456' } }, res);
    expect(res.status).toHaveBeenCalledWith(403);
  }
  user = mkUser('EMPLOYEE');
  const { key } = await turnOn();
  let res = response();
  await disableTwoFactor({ ...me(), body: { password: 'sai', code: codeAt(key, 1) } }, res);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(row.enabledAt).toBeTruthy();
  res = response();
  await disableTwoFactor({ ...me(), body: { password: PASSWORD, code: codeAt(key, 1) } }, res);
  expect(res.json).toHaveBeenCalledWith({ enabled: false });
  expect(row).toBeNull();
});

test('chỉ SUPER_ADMIN gỡ mã hai lớp của người khác cùng công ty, không gỡ của mình', async () => {
  await turnOn();
  const asRole = (role: string, id = 'u-boss', password = PASSWORD) => ({ authUser: { id, organizationId: 'org-a', role }, params: { userId: 'u-1' }, body: { password }, get: () => undefined } as any);
  let bad = response();
  await resetTwoFactor(asRole('SUPER_ADMIN', 'u-boss', 'sai'), bad);
  expect(bad.status).toHaveBeenCalledWith(400);
  expect(row).not.toBeNull();
  let res = response();
  await resetTwoFactor(asRole('IT'), res);
  expect(res.status).toHaveBeenCalledWith(403);
  res = response();
  await resetTwoFactor(asRole('SUPER_ADMIN', 'u-1'), res);
  expect(res.status).toHaveBeenCalledWith(400);
  res = response();
  await resetTwoFactor(asRole('SUPER_ADMIN'), res);
  expect(res.json).toHaveBeenCalledWith({ enabled: false });
  const sql = db.$executeRaw.mock.calls.find((c: any) => c[0].join('?').includes('DELETE'));
  expect(sql.slice(1)).toEqual(['u-1', 'org-a']);
  await settle();
  expect(audits()).toContain('AUTH_TOTP_RESET');
});

test('SUPER_ADMIN mất điện thoại: dùng mã khôi phục gắn máy mới, mã hai lớp vẫn bật suốt', async () => {
  user = mkUser('SUPER_ADMIN');
  const { key: oldKey, recovery } = await turnOn();
  let res = response();
  await setupTwoFactor({ ...me(), body: { password: PASSWORD } }, res);           // đã bật: thiếu mã thì không cho
  expect(res.status).toHaveBeenCalledWith(400);
  res = response();
  await setupTwoFactor({ ...me(), body: { password: PASSWORD, code: recovery[0] } }, res);
  const newKey = res.json.mock.calls[0][0].key.replace(/ /g, '');
  expect(row.enabledAt).toBeTruthy();
  res = response();
  await login(loginReq(codeAt(oldKey, 1)), res);                                   // trước khi xác nhận, máy cũ vẫn là khoá
  expect(res.json.mock.calls[0][0].token).toEqual(expect.any(String));
  res = response();
  await enableTwoFactor({ ...me(), body: { code: codeAt(newKey, 1) } }, res);
  expect(res.json.mock.calls[0][0].recoveryCodes).toHaveLength(8);
  res = response();
  await login(loginReq(recovery[1]), res);                                         // bộ mã cũ hết dùng
  expect(res.json.mock.calls[0][0].code).toBe('TOTP_INVALID');
  expect(openSecret(row.secret)!.equals(base32Decode(newKey))).toBe(true);        // khoá đã là của máy mới
  expect(openSecret(row.secret)!.equals(base32Decode(oldKey))).toBe(false);
});
