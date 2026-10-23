import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { prisma } from '../db';

const expo = new Expo();

export async function sendPushNotification(userId: string, title: string, body: string, data: any = {}) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { pushToken: true, organizationId: true }
    });

    if (!user) return;

    // Save notification to DB for in-app viewing
    await prisma.notification.create({
      data: {
        userId,
        organizationId: user.organizationId,
        type: (typeof data?.type === 'string' && data.type) ? data.type : 'SYSTEM',
        title,
        body,
        isRead: false
      }
    });

    if (!user.pushToken || !Expo.isExpoPushToken(user.pushToken)) {
      console.log(`User ${userId} has no valid push token`);
      return;
    }

    const messages: ExpoPushMessage[] = [{
      to: user.pushToken,
      sound: 'default',
      title,
      body,
      data
    }];

    const chunks = expo.chunkPushNotifications(messages);
    
    for (const chunk of chunks) {
      try {
        const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
        console.log('Push notification sent:', ticketChunk);
      } catch (error) {
        console.error('Error sending push chunk:', error);
      }
    }
  } catch (error) {
    console.error('Error in sendPushNotification:', error);
  }
}
