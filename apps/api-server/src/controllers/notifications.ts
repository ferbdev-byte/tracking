import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { createHash } from 'crypto';

const WEB_READ_TYPE = 'WEB_READ_RECEIPT';
function readKeys(body: unknown): string[] | null {
  const keys = (body as { keys?: unknown } | null)?.keys;
  if (!Array.isArray(keys) || keys.length > 100 || keys.some(key => typeof key !== 'string' || key.length > 240 || !/^(stored|leave|report|heartbeat|geofence|forgot_end|overtime|payroll)_[A-Za-z0-9_.:@+-]+$/.test(key))) return null;
  return [...new Set(keys)];
}
function receiptId(organizationId: string, userId: string, key: string) {
  return 'web-read-' + createHash('sha256').update(JSON.stringify([organizationId, userId, key])).digest('hex');
}

// Read receipts are private preferences, never business notifications or push payloads.
export const getWebNotificationReadState = async (req: AuthorizedRequest, res: Response) => {
  const user = req.authUser;
  if (!user?.id || !user.organizationId) return res.status(401).json({ error: 'Unauthorized' });
  const keys = readKeys(req.body);
  if (!keys) return res.status(400).json({ error: 'Invalid notification keys (maximum 100)' });
  if (!keys.length) return res.json({ readKeys: [] });
  try {
    const receipts = new Map(keys.filter(key => !key.startsWith('stored_')).map(key => [receiptId(user.organizationId, user.id, key), key]));
    const stored = keys.filter(key => key.startsWith('stored_')).map(key => key.slice(7));
    const rows = await prisma.notification.findMany({ where: {
      organizationId: user.organizationId, userId: user.id, isRead: true,
      OR: [{ id: { in: [...receipts.keys()] }, type: WEB_READ_TYPE }, { id: { in: stored }, type: { not: WEB_READ_TYPE } }]
    }, select: { id: true, type: true } });
    return res.json({ readKeys: rows.map(row => row.type === WEB_READ_TYPE ? receipts.get(row.id) : `stored_${row.id}`).filter(Boolean) });
  } catch {
    return res.status(500).json({ error: 'Could not load read state' });
  }
};

export const markWebNotificationsRead = async (req: AuthorizedRequest, res: Response) => {
  const user = req.authUser;
  if (!user?.id || !user.organizationId) return res.status(401).json({ error: 'Unauthorized' });
  const keys = readKeys(req.body);
  if (!keys) return res.status(400).json({ error: 'Invalid notification keys (maximum 100)' });
  if (!keys.length) return res.json({ success: true });
  try {
    const derived = keys.filter(key => !key.startsWith('stored_'));
    const stored = keys.filter(key => key.startsWith('stored_')).map(key => key.slice(7));
    await prisma.$transaction([
      ...(stored.length ? [prisma.notification.updateMany({ where: { organizationId: user.organizationId, userId: user.id, id: { in: stored }, type: { not: WEB_READ_TYPE } }, data: { isRead: true } })] : []),
      ...(derived.length ? [prisma.notification.createMany({ data: derived.map(key => ({ id: receiptId(user.organizationId, user.id, key), organizationId: user.organizationId, userId: user.id, type: WEB_READ_TYPE, title: '', body: key, isRead: true })), skipDuplicates: true })] : [])
    ]);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Could not save read state' });
  }
};

export const getMyNotifications = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const notifications = await prisma.notification.findMany({
      where: {
        userId: authUser.id,
        organizationId: authUser.organizationId,
        type: { not: WEB_READ_TYPE }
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
