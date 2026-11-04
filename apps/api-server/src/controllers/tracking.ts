import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { socketService } from '../services/SocketService';

export const processHeartbeat = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const now = new Date();

    // One statement (find the newest open shift and stamp it) instead of a read plus an implicit transaction: 1 round trip, not 4.
    const updated = await prisma.$queryRaw<Array<{ id: string }>>`
      UPDATE "Attendance" SET "lastHeartbeatAt" = ${now}
      WHERE "id" = (SELECT "id" FROM "Attendance" WHERE "userId" = ${authUser.id} AND "endTime" IS NULL ORDER BY "startTime" DESC LIMIT 1)
        AND "endTime" IS NULL
      RETURNING "id"`;

    if (updated.length === 0) {
      // Reject heartbeat if no active tracking session
      return res.status(400).json({ error: 'No active shift found' });
    }

    socketService.emitToAuthorizedScope(
      'user_heartbeat_update',
      {
        userId: authUser.id,
        lastHeartbeatAt: now,
      },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId
    );

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error processing heartbeat:', error);
    res.status(500).json({ error: 'Failed to process heartbeat' });
  }
};
