jest.mock('../src/db', () => ({ prisma: { $transaction: jest.fn(), user: { updateMany: jest.fn() } } }));
jest.mock('expo-server-sdk', () => ({ Expo: { isExpoPushToken: (value: string) => /^ExponentPushToken\[[^\]]+\]$/.test(value) } }));
import { prisma } from '../src/db';
import { savePushToken, removePushToken } from '../src/controllers/pushTokens';
const db = prisma as any;
const pushToken = 'ExponentPushToken[synthetic-device]';
const user = { id: 'user-a', organizationId: 'org-a' };
const response = () => { const res: any = { status: jest.fn(), json: jest.fn() }; res.status.mockReturnValue(res); return res; };
beforeEach(() => jest.clearAllMocks());
test('rejects unauthenticated, malformed and oversized registrations before database access', async () => {
  for (const [authUser, token, code] of [[undefined, pushToken, 401], [user, 'invalid', 400], [user, 'x'.repeat(201), 400]] as const) {
    const res = response(); await savePushToken({ authUser, body: { pushToken: token } } as any, res);
    expect(res.status).toHaveBeenCalledWith(code);
  }
  expect(db.$transaction).not.toHaveBeenCalled();
});
test('claims token under a transaction lock and removes previous account ownership', async () => {
  // $executeRaw: pg_advisory_xact_lock returns void, which $queryRaw cannot deserialize (production 500).
  const tx = { $executeRaw: jest.fn().mockResolvedValue(1), user: { updateMany: jest.fn(), update: jest.fn() } };
  db.$transaction.mockImplementation((fn: any) => fn(tx));
  const res = response(); await savePushToken({ authUser: user, body: { pushToken } } as any, res);
  expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
  expect(tx.user.updateMany).toHaveBeenCalledWith({ where: { pushToken, id: { not: user.id } }, data: { pushToken: null } });
  expect(tx.user.update).toHaveBeenCalledWith({ where: user, data: { pushToken } });
  expect(res.json).toHaveBeenCalledWith({ message: 'Push token saved successfully' });
});
test('logout clears only the authenticated account and expected device token', async () => {
  const res = response(); await removePushToken({ authUser: user, body: { pushToken } } as any, res);
  expect(db.user.updateMany).toHaveBeenCalledWith({ where: { ...user, pushToken }, data: { pushToken: null } });
});
test('database failure returns generic error without exposing token', async () => {
  db.$transaction.mockRejectedValue(new Error(pushToken));
  const res = response(); await savePushToken({ authUser: user, body: { pushToken } } as any, res);
  expect(res.status).toHaveBeenCalledWith(500);
  expect(JSON.stringify(res.json.mock.calls)).not.toContain(pushToken);
});
