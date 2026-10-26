import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { prisma } from '../db';

const expo = new Expo();

/** Sends only the push; payroll persists its in-app notification in the publication transaction. */
export async function deliverPushNotification(userId: string, title: string, body: string, data: Record<string, unknown> = {}) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { pushToken: true } });
  const token = user?.pushToken;
  if (!token || !Expo.isExpoPushToken(token)) return;
  const message: ExpoPushMessage = { to: token, sound: 'default', title, body, data: { ...data, userId } };
  // shortcut: push retries are in memory; add a delivery outbox when retry must survive server restarts.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const [ticket] = await expo.sendPushNotificationsAsync([message]);
      if (ticket?.status === 'ok') return;
      if (ticket?.status === 'error') {
        const code = ticket.details?.error;
        if (code === 'DeviceNotRegistered') {
          await prisma.user.updateMany({ where: { id: userId, pushToken: token }, data: { pushToken: null } });
          return;
        }
        if (code !== 'MessageRateExceeded') {
          console.error('[push] Delivery rejected:', code || 'unknown');
          return;
        }
      }
    } catch {
      // A transport failure can be transient; retry without logging tokens or payloads.
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
  }
  console.error('[push] Retry limit reached');
}

export async function sendPushNotification(userId: string, title: string, body: string, data: Record<string, unknown> = {}) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
    if (!user) return;
    await prisma.notification.create({ data: {
      userId, organizationId: user.organizationId,
      type: typeof data.type === 'string' && data.type ? data.type : 'SYSTEM',
      title, body, isRead: false
    } });
    await deliverPushNotification(userId, title, body, data);
  } catch {
    console.error('[notification] Could not create or deliver notification');
  }
}
