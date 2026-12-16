/**
 * B116: the audit log records logins (and wrong passwords on a real account) and settings changes; SUPER_ADMIN and IT
 * see them on Nhật ký, ADMIN does not. No password, token or setting value reaches the record. Prisma is a fake.
 */
import * as bcrypt from 'bcryptjs';
import { prisma } from '../src/db';
import { login } from '../src/controllers/auth';
import { getSettings, updateSettings } from '../src/controllers/settings';
import { getAuditLogs } from '../src/controllers/audit';

jest.mock('../src/db', () => ({ prisma: {
  $queryRaw: jest.fn(), $transaction: jest.fn(async (ops: unknown[]) => ops),
  user: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  auditLog: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  systemSetting: { upsert: jest.fn(), findMany: jest.fn() },
  organization: { findUnique: jest.fn(), update: jest.fn() },
} }));
jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
jest.mock('../src/services/AuthSessions', () => ({ resolveAuthSession: jest.fn(async () => undefined) }));
jest.mock('../src/services/DeveloperGpsPrivacy', () => ({ gpsCollectionPaused: jest.fn(async () => false) }));
jest.mock('../src/services/SocketService', () => ({ getIo: () => null, getIO: () => null }));
jest.mock('../src/jobs/cron', () => ({ getLastAutoCheckoutRun: () => null }));
jest.mock('../src/controllers/dev', () => ({ auditDevRead: jest.fn() }));

const db = prisma as any;
const PASSWORD = 'right-pass-123';
const user = { id: 'u-1', username: 'an.nguyen', password: bcrypt.hashSync(PASSWORD, 4), role: 'ADMIN', rbacRole: { name: 'ADMIN' }, organizationId: 'org-a', isActive: true, organization: { name: 'Org A' } };
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
const settle = () => new Promise((resolve) => setImmediate(resolve)); // logAuditEvent is fire-and-forget
const audits = () => db.auditLog.create.mock.calls.map((c: any) => c[0].data);
const loginReq = (password: string) => ({ body: { username: 'an.nguyen', password }, ip: '10.0.0.9', get: (h: string) => (h === 'User-Agent' ? 'Test browser' : undefined) } as any);

beforeAll(() => { process.env.JWT_SECRET = 'audit-login-settings-test-secret'; });
afterAll(() => { delete process.env.JWT_SECRET; });
beforeEach(() => {
  jest.clearAllMocks();
  db.$queryRaw.mockResolvedValue([{ id: user.id }]);
  db.user.findUnique.mockResolvedValue(user);
  db.auditLog.create.mockResolvedValue({});
});

test('a successful login writes AUTH_LOGIN for that account, without password or token', async () => {
  const res = response();
  await login(loginReq(PASSWORD), res);
  await settle();
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String) }));
  expect(audits()).toEqual([expect.objectContaining({ organizationId: 'org-a', actorUserId: 'u-1', action: 'AUTH_LOGIN', resourceType: 'User', ipAddress: '10.0.0.9' })]);
  const text = JSON.stringify(audits());
  expect(text).not.toContain(PASSWORD);
  expect(text).not.toContain(res.json.mock.calls[0][0].token);
  expect(JSON.parse(audits()[0].metadata)).toEqual({ device: 'Test browser' });
});

test('a wrong password on a real account writes AUTH_LOGIN_FAILED; an unknown name writes nothing', async () => {
  const res = response();
  await login(loginReq('wrong-pass-999'), res);
  await settle();
  expect(res.status).toHaveBeenCalledWith(401);
  expect(audits().map((a: any) => a.action)).toEqual(['AUTH_LOGIN_FAILED']);
  expect(JSON.stringify(audits())).not.toContain('wrong-pass-999');

  db.auditLog.create.mockClear();
  db.$queryRaw.mockResolvedValue([]);
  await login(loginReq('wrong-pass-999'), response());
  await settle();
  expect(audits()).toEqual([]);
});

const settingsReq = (body: unknown) => ({ authUser: { id: 'u-1', organizationId: 'org-a', role: 'SUPER_ADMIN' }, body, ip: '10.0.0.9' } as any);

test('a settings change writes SETTINGS_UPDATE with the key names, never the values', async () => {
  db.systemSetting.findMany.mockResolvedValue([]);
  db.organization.findUnique.mockResolvedValue({ name: 'Org A secret-ish' });
  const res = response();
  await updateSettings(settingsReq({ 'company.name': 'Org A secret-ish', 'maps.geofenceAlerts': false }), res);
  await settle();
  expect(res.status).not.toHaveBeenCalled();
  expect(audits()).toEqual([expect.objectContaining({ organizationId: 'org-a', actorUserId: 'u-1', action: 'SETTINGS_UPDATE', resourceType: 'SystemSetting' })]);
  expect(JSON.parse(audits()[0].metadata)).toEqual({ keys: ['company.name', 'maps.geofenceAlerts'] });
  expect(audits()[0].metadata).not.toContain('secret-ish');
});

// B116 GĐ3: every key the form saves is read by the server; the rest is dropped instead of being stored for nobody.
test('the company name is the organization name; the geofence switch is stored; display-only keys are dropped', async () => {
  db.systemSetting.findMany.mockResolvedValue([{ key: 'maps.geofenceAlerts', value: false }]);
  db.organization.findUnique.mockResolvedValue({ name: 'Tên mới' });
  const res = response();
  await updateSettings(settingsReq({ 'company.name': '  Tên mới  ', 'maps.geofenceAlerts': false, 'system.timezone': 'Asia/Ho_Chi_Minh', 'maps.provider': 'ArcGIS' }), res);
  expect(res.status).not.toHaveBeenCalled();
  expect(db.organization.update).toHaveBeenCalledWith({ where: { id: 'org-a' }, data: { name: 'Tên mới' } });
  expect(db.systemSetting.upsert).toHaveBeenCalledTimes(1);
  expect(db.systemSetting.upsert.mock.calls[0][0]).toEqual(expect.objectContaining({ where: { organizationId_key: { organizationId: 'org-a', key: 'maps.geofenceAlerts' } }, update: { value: false } }));
  expect(res.json).toHaveBeenCalledWith({ 'company.name': 'Tên mới', 'maps.geofenceAlerts': false });
  expect(db.systemSetting.findMany.mock.calls[0][0].where).toEqual({ organizationId: 'org-a', key: { in: ['company.name', 'maps.geofenceAlerts'] } });
});

test('wrong values, accounting keys and an empty form are refused without writing', async () => {
  for (const [body, code] of [
    [{ 'company.name': '   ' }, 400], [{ 'company.name': 'x'.repeat(101) }, 400], [{ 'maps.geofenceAlerts': 'no' }, 400],
    [{ 'system.timezone': 'UTC' }, 400], [{ 'maps.geofenceAlerts': true, 'accounting.spendLimit': 1 }, 403], [[], 400],
  ] as const) {
    const res = response();
    await updateSettings(settingsReq(body), res);
    expect(res.status).toHaveBeenCalledWith(code);
  }
  expect(db.organization.update).not.toHaveBeenCalled();
  expect(db.systemSetting.upsert).not.toHaveBeenCalled();
});

test('the form reads only its own keys: accounting settings never come back to it', async () => {
  db.systemSetting.findMany.mockResolvedValue([]);
  db.organization.findUnique.mockResolvedValue({ name: 'Org A' });
  const res = response();
  await getSettings(settingsReq(undefined), res);
  expect(res.json).toHaveBeenCalledWith({ 'company.name': 'Org A', 'maps.geofenceAlerts': true });
  expect(db.systemSetting.findMany.mock.calls[0][0].where.key).toEqual({ in: ['company.name', 'maps.geofenceAlerts'] });
});

test('Nhật ký: SUPER_ADMIN sees logins and settings changes, ADMIN does not', async () => {
  db.user.findMany.mockResolvedValue([]);
  db.auditLog.findMany.mockResolvedValue([]);
  const actionsFor = async (role: string) => {
    db.auditLog.findMany.mockClear();
    await getAuditLogs({ authUser: { id: `v-${role}`, organizationId: 'org-a', role }, query: {} } as any, response());
    return db.auditLog.findMany.mock.calls[0][0].where.action.in as string[];
  };
  const owner = await actionsFor('SUPER_ADMIN');
  const admin = await actionsFor('ADMIN');
  for (const a of ['AUTH_LOGIN', 'AUTH_LOGIN_FAILED', 'SETTINGS_UPDATE']) {
    expect(owner).toContain(a);
    expect(admin).not.toContain(a);
  }
});
