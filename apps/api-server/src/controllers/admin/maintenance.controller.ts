import { Response } from 'express';
import { prisma } from '../../db';
import { AuthorizedRequest } from '../../middleware/authorization';
import { cleanOldDataSchema } from '../../utils/validation';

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

    const result = await prisma.location.deleteMany({
      where: {
        AND: [
          { deviceTime: { lt: cutoffDate } },
          { organizationId: authUser.organizationId }
        ]
      }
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
