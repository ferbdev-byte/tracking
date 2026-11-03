import { acceptTerms, getTerms, TERMS_VERSION } from '../src/controllers/terms';
import { prisma } from '../src/db';
jest.mock('../src/db', () => ({ prisma: { auditLog: { findFirst: jest.fn() }, $transaction: jest.fn() } }));
const db = prisma as any;
const req = (body = { accepted: true, version: TERMS_VERSION }) => ({ authUser: { id: 'user-a', organizationId: 'org-a' }, body } as any);
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
const stamp = new Date('2026-10-25T09:00:00Z');
beforeEach(() => jest.resetAllMocks());
test('anonymous status and acceptance are rejected', async () => {
  for (const handler of [getTerms, acceptTerms]) { const res = response(); await handler({ body: {} } as any, res); expect(res.status).toHaveBeenCalledWith(401); }
  expect(db.$transaction).not.toHaveBeenCalled();
});
test.each([{ accepted: false, version: TERMS_VERSION }, { accepted: 'true', version: TERMS_VERSION }, { accepted: true, version: 'old' }, { accepted: true, version: TERMS_VERSION, userId: 'someone-else' }])('explicit current consent only: %j', async body => {
  const res = response(); await acceptTerms(req(body as any), res); expect(res.status).toHaveBeenCalledWith(400); expect(db.$transaction).not.toHaveBeenCalled();
});
test('status is scoped to the authenticated account and org', async () => {
  db.auditLog.findFirst.mockResolvedValue({ timestamp: stamp }); const res = response(); await getTerms(req(), res);
  expect(db.auditLog.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ actorUserId: 'user-a', organizationId: 'org-a' }) }));
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-a', acceptedAt: stamp.toISOString(), sections: expect.any(Array) }));
});
test('new accounts are not accepted implicitly', async () => {
  db.auditLog.findFirst.mockResolvedValue(null); const res = response(); await getTerms(req(), res); expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ acceptedAt: null }));
});
test('concurrent retries produce one durable receipt with server-owned identity', async () => {
  let receipt: { timestamp: Date } | null = null; let tail = Promise.resolve();
  const tx = { $queryRaw: jest.fn().mockResolvedValue([{ id: 'user-a' }]), auditLog: { findFirst: jest.fn(async () => receipt), create: jest.fn(async () => receipt = { timestamp: stamp }) } };
  db.$transaction.mockImplementation((fn: any) => { const next = tail.then(() => fn(tx)); tail = next.then(() => undefined); return next; });
  const responses = Array.from({length: 8}, response);
  await Promise.all(responses.map(res => acceptTerms(req(), res)));
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
  expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorUserId: 'user-a', organizationId: 'org-a', resourceId: 'user-a', metadata: expect.stringContaining('sha256') }) }));
  for (const res of responses) expect(res.json).toHaveBeenCalledWith({ userId: 'user-a', version: TERMS_VERSION, acceptedAt: stamp.toISOString() });
});
test('database failure never reports successful acceptance', async () => {
  db.$transaction.mockRejectedValue(new Error('offline')); const res = response(); await acceptTerms(req(), res); expect(res.status).toHaveBeenCalledWith(503);
  expect(res.json).not.toHaveBeenCalledWith(expect.objectContaining({ acceptedAt: expect.any(String) }));
});
