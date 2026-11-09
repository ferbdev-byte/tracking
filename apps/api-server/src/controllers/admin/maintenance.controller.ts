import { Response } from 'express';
import { prisma } from '../../db';
import { AuthorizedRequest } from '../../middleware/authorization';
import { cleanOldDataSchema } from '../../utils/validation';
import { sanitizeAuditMetadata } from '../../utils/auditLogger';

export const cleanOldData = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    // RBAC is now enforced via requirePermission('users.manage') on the route

    const validationResult = cleanOldDataSchema.safeParse(req.query);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors
      });
    }

    const { days } = validationResult.data;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    // Irreversible: the audit row is written in the same transaction, so no purge happens without a trace.
    const result = await prisma.$transaction(async (tx) => {
      const deleted = await tx.location.deleteMany({
        where: {
          AND: [
            { deviceTime: { lt: cutoffDate } },
            { organizationId: authUser.organizationId }
          ]
        }
      });
      await tx.auditLog.create({
        data: {
          organizationId: authUser.organizationId,
          actorUserId: authUser.id,
          action: 'DATA_RETENTION_PURGE',
          resourceType: 'Location',
          resourceId: null,
          metadata: sanitizeAuditMetadata({ days, cutoff: cutoffDate.toISOString(), deletedCount: deleted.count }),
          ipAddress: req.ip || null
        }
      });
      return deleted;
    });

    res.json({
      message: `Deleted ${result.count} location records older than ${days} days.`,
      deletedCount: result.count
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
