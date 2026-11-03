import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { deliverPushNotification } from '../services/notification';
import { SUPPORT_CATEGORY_LABELS } from './audit';

const RECIPIENT_ROLES = ['SUPER_ADMIN', 'IT'];
export const supportReportSchema = z.object({
  category: z.enum(['BUG', 'FEEDBACK', 'ACCOUNT', 'OTHER']),
  message: z.string().trim().min(1, 'Vui lòng mô tả vấn đề.').max(2000, 'Mô tả tối đa 2000 ký tự.'),
  appVersion: z.string().trim().max(100).optional(),
  platform: z.string().trim().max(50).optional(),
});

/** POST /support/report — no new table: AuditLog row + in-app notification (and push) to SUPER_ADMIN/IT of the same organization. */
export async function createSupportReport(req: AuthorizedRequest, res: Response) {
  const user = req.authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const parsed = supportReportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input data', details: parsed.error.errors });
  const { category, message, appVersion, platform } = parsed.data;
  const title = `${SUPPORT_CATEGORY_LABELS[category]} từ @${user.username || 'người dùng'}`;
  const device = [platform, appVersion].filter(Boolean).join(' · ');
  try {
    const recipients = await prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true, id: { not: user.id }, OR: [{ role: { in: RECIPIENT_ROLES } }, { rbacRole: { name: { in: RECIPIENT_ROLES } } }] },
      select: { id: true },
    });
    // Full text stays in our database; the push (third-party transport) carries no report content.
    if (recipients.length) await prisma.notification.createMany({ data: recipients.map(r => ({ userId: r.id, organizationId: user.organizationId, type: 'SUPPORT_REPORT', title, body: device ? `${message}\n\n${device}` : message })) });
    // Audit metadata is capped at 2 KB, so it keeps an excerpt; the full text is in the notifications above.
    logAuditEvent({ req, action: 'SUPPORT_REPORT', resourceType: 'SupportReport', resourceId: user.id, metadata: { category, message: message.slice(0, 400), appVersion, platform, recipients: recipients.length } });
    for (const r of recipients) deliverPushNotification(r.id, title, 'Có báo cáo hỗ trợ mới. Mở ứng dụng để xem chi tiết.', { type: 'SUPPORT_REPORT' }).catch(() => undefined);
    return res.status(201).json({ success: true, receivedAt: new Date().toISOString() });
  } catch {
    return res.status(503).json({ error: 'Chưa gửi được báo cáo. Vui lòng thử lại.' });
  }
}
