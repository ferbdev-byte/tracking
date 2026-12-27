// HTTP checks through the real /api/v1 router: terms gate (RB-299) and mobile support report.
import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import router from '../src/routes';
import { prisma } from '../src/db';
import { deliverPushNotification } from '../src/services/notification';
import { TERMS_VERSION } from '../src/controllers/terms';

jest.mock('../src/db', () => ({ prisma: {
  user: { findUnique: jest.fn(), findMany: jest.fn() },
  role: { findFirst: jest.fn() },
  auditLog: { findFirst: jest.fn(), create: jest.fn() },
  notification: { createMany: jest.fn() },
  $transaction: jest.fn(),
} }));
jest.mock('../src/services/notification', () => ({ deliverPushNotification: jest.fn(), sendPushNotification: jest.fn() }));
// ESM-only dependencies of unrelated routes (Firebase identity, Expo push SDK) cannot load under ts-jest CommonJS.
jest.mock('../src/services/FirebaseIdentity', () => ({ verifyFirebaseIdentity: jest.fn() }));
jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));

const db = prisma as any;
const SECRET = 'mobile-backend-routes-secret';
let base: string;
let server: ReturnType<express.Express['listen']>;
const account = (id: string) => ({ id, username: `user-${id}`, role: 'USER', roleId: 'role-employee', rbacRole: { name: 'EMPLOYEE' }, organizationId: 'org-a', departmentId: null, teamId: null, isActive: true, sessionsRevokedAt: null, allowTrackingWithoutShift: false });
const call = (path: string, { userId, body }: { userId?: string; body?: unknown } = {}) => fetch(base + path, {
  method: body === undefined ? 'GET' : 'POST',
  headers: { 'Content-Type': 'application/json', ...(userId ? { Authorization: `Bearer ${jwt.sign({ userId, role: 'USER' }, SECRET)}` } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

beforeAll(async () => {
  process.env.JWT_SECRET = SECRET;
  delete process.env.AUTH_SESSIONS_ENABLED;
  const app = express(); app.use(express.json()); app.use('/api/v1', router);
  server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.on('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); delete process.env.JWT_SECRET; });
beforeEach(() => {
  jest.clearAllMocks();
  db.user.findUnique.mockImplementation(async ({ where }: any) => account(where.id));
  db.role.findFirst.mockResolvedValue({ name: 'EMPLOYEE' }); // B255: loadAuthContext reads the RBAC role beside the account (the account's rbacRole)
  db.user.findMany.mockResolvedValue([{ id: 'super' }, { id: 'it' }]);
  db.auditLog.findFirst.mockResolvedValue(null);
  db.auditLog.create.mockResolvedValue({});
  db.notification.createMany.mockResolvedValue({ count: 2 });
  (deliverPushNotification as jest.Mock).mockResolvedValue(undefined);
});

describe('terms gate is mounted behind authentication', () => {
  test('anonymous GET/POST are rejected with 401 before reaching the controller', async () => {
    expect((await call('/auth/terms')).status).toBe(401);
    expect((await call('/auth/terms/accept', { body: { accepted: true, version: TERMS_VERSION } })).status).toBe(401);
    expect(db.auditLog.findFirst).not.toHaveBeenCalled();
  });
  test('GET /auth/terms returns the shape TermsService.loadTerms validates', async () => {
    const res = await call('/auth/terms', { userId: 'u-terms' });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ userId: 'u-terms', version: TERMS_VERSION, acceptedAt: null, sections: expect.any(Array) });
    expect(data.sections.length).toBeGreaterThan(0);
    expect(data.sections.every((s: any) => typeof s.title === 'string' && typeof s.body === 'string')).toBe(true);
  });
  test('POST /auth/terms/accept stores a receipt for the authenticated account only', async () => {
    const stamp = new Date('2026-11-03T02:00:00Z');
    const tx = { $queryRaw: jest.fn().mockResolvedValue([{ id: 'u-accept' }]), auditLog: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ timestamp: stamp }) } };
    db.$transaction.mockImplementation((run: any) => run(tx));
    const res = await call('/auth/terms/accept', { userId: 'u-accept', body: { accepted: true, version: TERMS_VERSION } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: 'u-accept', version: TERMS_VERSION, acceptedAt: stamp.toISOString() });
    expect(tx.auditLog.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ actorUserId: 'u-accept', organizationId: 'org-a', action: 'MOBILE_TERMS_ACCEPTED' }));
    expect((await call('/auth/terms/accept', { userId: 'u-accept', body: { accepted: true, version: 'old' } })).status).toBe(400);
  });
});

describe('POST /support/report', () => {
  const valid = { category: 'BUG', message: '  Không đồng bộ được vị trí  ', appVersion: '2.4.0', platform: 'android' };
  test('requires authentication', async () => {
    expect((await call('/support/report', { body: valid })).status).toBe(401);
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });
  test.each([
    [{ ...valid, category: 'SPAM' }],
    [{ ...valid, message: '   ' }],
    [{ ...valid, message: 'x'.repeat(2001) }],
    [{ ...valid, appVersion: 'v'.repeat(101) }],
    [{ category: 'BUG' }],
  ])('rejects invalid body %#', async body => {
    const res = await call('/support/report', { userId: 'u-invalid', body });
    expect(res.status).toBe(400);
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });
  test('notifies active SUPER_ADMIN/IT of the same org (not the reporter) and audits SUPPORT_REPORT', async () => {
    const res = await call('/support/report', { userId: 'u-report', body: { ...valid, message: 'x'.repeat(1980) + '  Không đồng bộ' } });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true, receivedAt: expect.any(String) });
    const where = db.user.findMany.mock.calls[0][0].where;
    expect(where).toEqual(expect.objectContaining({ organizationId: 'org-a', isActive: true, id: { not: 'u-report' } }));
    expect(where.OR).toEqual([{ role: { in: ['SUPER_ADMIN', 'IT'] } }, { rbacRole: { name: { in: ['SUPER_ADMIN', 'IT'] } } }]);
    const rows = db.notification.createMany.mock.calls[0][0].data;
    expect(rows.map((r: any) => r.userId)).toEqual(['super', 'it']);
    expect(rows[0]).toEqual(expect.objectContaining({ organizationId: 'org-a', type: 'SUPPORT_REPORT', title: 'Báo lỗi từ @user-u-report' }));
    expect(rows[0].body.startsWith('x'.repeat(1980))).toBe(true);
    expect(rows[0].body.endsWith('android · 2.4.0')).toBe(true);
    const push = (deliverPushNotification as jest.Mock).mock.calls;
    expect(push.map(c => c[0])).toEqual(['super', 'it']);
    expect(push[0][2]).not.toContain('xxxx'); // push transport carries no report text
    await new Promise(resolve => setImmediate(resolve));
    const audit = db.auditLog.create.mock.calls.find((c: any) => c[0].data.action === 'SUPPORT_REPORT')[0].data;
    expect(audit).toEqual(expect.objectContaining({ organizationId: 'org-a', actorUserId: 'u-report', resourceType: 'SupportReport' }));
    expect(Buffer.byteLength(audit.metadata, 'utf8')).toBeLessThanOrEqual(2048);
    expect(JSON.parse(audit.metadata)).toEqual(expect.objectContaining({ category: 'BUG', recipients: 2 }));
  });
  test('database failure is reported as 503, never as success', async () => {
    db.notification.createMany.mockRejectedValue(new Error('offline'));
    expect((await call('/support/report', { userId: 'u-fail', body: valid })).status).toBe(503);
  });
  test('rate-limited per user: 5 reports per 10 minutes', async () => {
    for (let i = 0; i < 5; i++) expect((await call('/support/report', { userId: 'u-limit', body: valid })).status).toBe(201);
    const limited = await call('/support/report', { userId: 'u-limit', body: valid });
    expect(limited.status).toBe(429);
    expect((await limited.json()).code).toBe('SUPPORT_RATE_LIMITED');
    expect((await call('/support/report', { userId: 'u-other', body: valid })).status).toBe(201);
  });
});
