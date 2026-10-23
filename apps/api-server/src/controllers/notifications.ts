import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

export const getMyNotifications = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const notifications = await prisma.notification.findMany({
      where: {
        userId: authUser.id,
        organizationId: authUser.organizationId
      },
      orderBy: { timestamp: 'desc' },
      take: 50
    });

    res.json({ data: notifications });
  } catch (error) {
    console.error('Error getMyNotifications:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const markNotificationAsRead = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const { id } = req.params;

    const notification = await prisma.notification.findFirst({
      where: {
        id,
        userId: authUser.id,
        organizationId: authUser.organizationId
      }
    });

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true }
    });

    res.json({ data: updated });
  } catch (error) {
    console.error('Error markNotificationAsRead:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const markAllNotificationsAsRead = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    await prisma.notification.updateMany({
      where: {
        userId: authUser.id,
        organizationId: authUser.organizationId,
        isRead: false
      },
      data: { isRead: true }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Error markAllNotificationsAsRead:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
