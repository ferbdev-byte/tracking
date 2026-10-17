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

    const openAttendance = await prisma.attendance.findFirst({
      where: {
        userId: authUser.id,
        endTime: null,
      },
      orderBy: {
        startTime: 'desc',
      },
    });

    if (!openAttendance) {
      // Reject heartbeat if no active tracking session
      return res.status(400).json({ error: 'No active shift found' });
    }

    const now = new Date();
    
    // Update the attendance record atomically
    const updateResult = await prisma.attendance.updateMany({
      where: { 
        id: openAttendance.id,
        endTime: null
      },
      data: {
        lastHeartbeatAt: now,
      },
    });

    if (updateResult.count === 0) {
      return res.status(400).json({ error: 'Shift ended before heartbeat could be recorded' });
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
