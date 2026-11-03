const mockSend = jest.fn();
jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken(token: string) { return token === 'synthetic-token'; } sendPushNotificationsAsync(messages: unknown) { return mockSend(messages); } } }));
jest.mock('../src/db', () => ({ prisma: { user: { findUnique: jest.fn(), updateMany: jest.fn() }, notification: { create: jest.fn() } } }));
import { prisma } from '../src/db';
import { deliverPushNotification, sendPushNotification } from '../src/services/notification';
const db = prisma as any;
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); db.user.findUnique.mockResolvedValue({ pushToken: 'synthetic-token', organizationId: 'org-test' }); });
afterEach(() => jest.useRealTimers());
test('transport failure retries and does not create duplicate in-app notifications', async () => {
  mockSend.mockRejectedValueOnce(new Error('synthetic transport')).mockResolvedValueOnce([{ status: 'ok', id: 'ticket-test' }]);
  const promise = sendPushNotification('user-test', 'Title', 'Body', { type: 'PAYROLL' }); await jest.runAllTimersAsync(); await promise;
  expect(mockSend).toHaveBeenCalledTimes(2); expect(db.notification.create).toHaveBeenCalledTimes(1);
});
test('invalid device token is cleared only if still assigned to that user', async () => {
  mockSend.mockResolvedValue([{ status: 'error', details: { error: 'DeviceNotRegistered' } }]);
  await deliverPushNotification('user-test', 'Title', 'Body');
  expect(db.user.updateMany).toHaveBeenCalledWith({ where: { id: 'user-test', pushToken: 'synthetic-token' }, data: { pushToken: null } });
  expect(mockSend).toHaveBeenCalledTimes(1); expect(db.notification.create).not.toHaveBeenCalled();
});
test('rate errors stop after three attempts', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockSend.mockResolvedValue([{ status: 'error', details: { error: 'MessageRateExceeded' } }]);
  const promise = deliverPushNotification('user-test', 'Title', 'Body'); await jest.runAllTimersAsync(); await promise;
  expect(mockSend).toHaveBeenCalledTimes(3); log.mockRestore();
});
test('missing token leaves persisted in-app notification available', async () => {
  db.user.findUnique.mockResolvedValue({ organizationId: 'org-test', pushToken: null });
  await sendPushNotification('user-test', 'Title', 'Body');
  expect(db.notification.create).toHaveBeenCalledTimes(1); expect(mockSend).not.toHaveBeenCalled();
});
