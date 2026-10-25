import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import devRouter from '../src/routes/dev';
import { prisma } from '../src/db';
import { deleteExpiredDevSnapshots, snapshotSchema } from '../src/controllers/dev';
import { devBodyParser, devToolsEnabled } from '../src/middleware/requireDeveloper';
jest.mock('../src/db', () => ({ prisma: { user: { findUnique: jest.fn() }, devDiagnosticSnapshot: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), deleteMany: jest.fn() }, auditLog: { create: jest.fn() } } }));
jest.mock('../src/controllers/systemOverview', () => ({ getSystemOverview: (_req: any, res: any) => res.json({ ok: true }) }));
const db = prisma as any;
const id = '91000000-0000-4000-8000-000000000001';
const deviceId = '92000000-0000-4000-8000-000000000001';
let base: string;
let server: ReturnType<express.Express['listen']>;
const token = jwt.sign({ userId: id, role: 'IT' }, 'dev-test-secret');
const payload = () => ({ deviceId, capturedAt: new Date().toISOString(), appVersion: '1.0', runtimeVersion: null, updateId: null, channel: null,
  pending: 2, synced: 10, quarantined: 0, oldestPendingAt: null, lastSyncAt: null, lastTaskRunAt: null, lastSyncResult: null, lastErrorStatus: null,
  backgroundRunning: true, isSyncing: false, dropped: { NO_USER_ID: 1 } });
async function request(path: string, body?: unknown, auth = true) {
  return fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
beforeAll(async () => {
  const app = express(); app.use('/dev', devToolsEnabled, devBodyParser, devRouter);
  server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.on('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); delete process.env.DEV_SNAPSHOTS_ENABLED; delete process.env.JWT_SECRET; delete process.env.DEV_USER_IDS; delete process.env.DEV_TOOLS_ENABLED; });
beforeEach(() => {
  jest.clearAllMocks(); process.env.DEV_SNAPSHOTS_ENABLED = 'true'; process.env.JWT_SECRET = 'dev-test-secret'; process.env.DEV_TOOLS_ENABLED = 'true'; process.env.DEV_USER_IDS = id;
  db.user.findUnique.mockResolvedValue({ id, username: 'vongoccuong', role: 'IT', rbacRole: { name: 'IT' }, roleId: 'role', organizationId: 'org-a', isActive: true });
  db.devDiagnosticSnapshot.findMany.mockResolvedValue([]); db.auditLog.create.mockResolvedValue({});
});
test('HTTP 200 dev, 403 normal/empty IDs, 404 disabled even without auth, 401 invalid auth', async () => {
  expect((await request('/dev/overview')).status).toBe(200);
  process.env.DEV_USER_IDS = ''; expect((await request('/dev/overview')).status).toBe(403);
  process.env.DEV_TOOLS_ENABLED = 'false'; expect((await request('/dev/overview', undefined, false)).status).toBe(404);
  process.env.DEV_TOOLS_ENABLED = 'true'; expect((await request('/dev/overview', undefined, false)).status).toBe(401);
});
test('snapshots reject arbitrary PII fields and negative counters', () => {
  expect(snapshotSchema.safeParse({ ...payload(), latitude: 1, fullName: 'employee' }).success).toBe(false);
  expect(snapshotSchema.safeParse({ ...payload(), pending: -1 }).success).toBe(false);
});
test('tenant filter and awaited audit; no details on audit failure', async () => {
  expect((await request('/dev/devices')).status).toBe(200);
  expect(db.devDiagnosticSnapshot.findMany.mock.calls[0][0].where.organizationId).toBe('org-a');
  expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorUserId: id, action: 'DEV_VIEW' }) }));
  db.auditLog.create.mockRejectedValueOnce(new Error('audit unavailable'));
  expect((await request('/dev/devices')).status).toBe(500);
});
test('history rejects cross-tenant cursors and invalid ranges', async () => {
  db.devDiagnosticSnapshot.findFirst.mockResolvedValue(null);
  expect((await request(`/dev/devices/${deviceId}/snapshots?cursor=${id}`)).status).toBe(400);
  expect((await request(`/dev/devices/${deviceId}/snapshots?from=2020-01-01T00:00:00.000Z`)).status).toBe(400);
});
test('retention deletes only snapshots older than seven days', async () => {
  await deleteExpiredDevSnapshots(); const where = db.devDiagnosticSnapshot.deleteMany.mock.calls[0][0].where;
  expect(Math.abs(where.receivedAt.lt.getTime() - (Date.now() - 7 * 86400000))).toBeLessThan(1000);
});
test('snapshot size limit then user rate limit', async () => {
  expect((await request('/dev/snapshots', { ...payload(), ignored: 'x'.repeat(17000) })).status).toBe(413);
  db.devDiagnosticSnapshot.create.mockResolvedValue({ id, receivedAt: new Date() });
  expect((await request('/dev/snapshots', payload())).status).toBe(201);
  expect(db.devDiagnosticSnapshot.create.mock.calls[0][0].data.actorUserId).toBe(id);
  expect((await request('/dev/snapshots', payload())).status).toBe(201);
  expect((await request('/dev/snapshots', payload())).status).toBe(429);
});

test('another allowlisted IT username cannot call any dev endpoint', async () => {
  db.user.findUnique.mockResolvedValue({ id, username: 'another-it', role: 'IT', rbacRole: { name: 'IT' }, roleId: 'role', organizationId: 'org-a', isActive: true });
  expect((await request('/dev/overview')).status).toBe(403);
  expect((await request('/dev/devices')).status).toBe(403);
  expect((await request('/dev/snapshots', payload())).status).toBe(403);
});

test('read-only mode works without snapshot storage or a migration', async () => {
  delete process.env.DEV_SNAPSHOTS_ENABLED;
  expect((await request('/dev/overview')).status).toBe(200);
  expect((await request('/dev/devices')).status).toBe(404);
  expect((await request('/dev/snapshots', payload())).status).toBe(404);
  await deleteExpiredDevSnapshots();
  expect(db.devDiagnosticSnapshot.deleteMany).not.toHaveBeenCalled();
  expect(db.devDiagnosticSnapshot.create).not.toHaveBeenCalled();
  expect(db.devDiagnosticSnapshot.findMany).not.toHaveBeenCalled();
});
