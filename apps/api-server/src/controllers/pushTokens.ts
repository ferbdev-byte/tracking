import { Response } from 'express';
import { Expo } from 'expo-server-sdk';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { savePushTokenSchema } from '../utils/validation';

function tokenFrom(req: AuthorizedRequest): string | null {
  const parsed = savePushTokenSchema.safeParse(req.body);
  return parsed.success && Expo.isExpoPushToken(parsed.data.pushToken) ? parsed.data.pushToken : null;
}

export async function savePushToken(req: AuthorizedRequest, res: Response) {
  const user = req.authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const pushToken = tokenFrom(req);
  if (!pushToken) return res.status(400).json({ error: 'Invalid Expo push token' });
  try {
    await prisma.$transaction(async tx => {
      // Serialize ownership of this device token, including switches between organizations.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${pushToken}, 0))`;
      await tx.user.updateMany({ where: { pushToken, id: { not: user.id } }, data: { pushToken: null } });
      await tx.user.update({ where: { id: user.id, organizationId: user.organizationId }, data: { pushToken } });
    });
    return res.json({ message: 'Push token saved successfully' });
  } catch (error) {
    console.error('[push-token] save failed:', error);
    return res.status(500).json({ error: 'Could not register notifications' });
  }
}

export async function removePushToken(req: AuthorizedRequest, res: Response) {
  const user = req.authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const pushToken = tokenFrom(req);
  if (!pushToken) return res.status(400).json({ error: 'Invalid Expo push token' });
  try {
    await prisma.user.updateMany({ where: { id: user.id, organizationId: user.organizationId, pushToken }, data: { pushToken: null } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Could not unregister notifications' });
  }
}
