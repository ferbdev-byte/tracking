import { auditDevRead } from './dev';
import { Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { AuthorizedRequest, invalidateAuthUserCache } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { roleCode } from '../utils/roleCode';
import { getIo, getIO, socketService } from '../services/SocketService';

interface UserActivityRow {
  userId: string;
  attendanceId: string | null;
  attendanceStartTime: Date | null;
  lastHeartbeatAt: Date | null;
  lastLocationTime: Date | null;
  lastLatitude: number | null;
  lastLongitude: number | null;
}

/**
 * GET /api/v1/admin/sessions/active
 * Exclusive to IT role: Lists active users/sessions with open sockets, shifts, and last heartbeat/location.
 * Maximum 2 DB roundtrips, limited to 200 records, excludes sensitive data.
 */
export const getActiveSessions = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (!authUser || !authUser.organizationId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (authUser.role !== 'IT') {
      return res.status(403).json({ error: 'Chỉ có vai trò IT mới có quyền xem danh sách phiên hoạt động' });
    }

    // 1st DB Roundtrip: Get up to 200 active users in the same organization (clean fields, no sensitive hashes/tokens)
    await auditDevRead(req, 'DevSessions');
    const users = await prisma.user.findMany({
      where: {
        organizationId: authUser.organizationId,
        isActive: true
      },
      take: 200,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        employeeCode: true,
        role: true,
        department: true,
        avatarUrl: true,
        sessionsRevokedAt: true,
        createdAt: true,
        rbacRole: { select: { name: true } }
      }
    });

    if (users.length === 0) {
      return res.json({
        data: [],
        total: 0,
        onlineCount: 0
      });
    }

    const userIds = users.map((u) => u.id);

    // 2nd DB Roundtrip: Fetch open shift (Attendance) + latest Location in a single optimized query with LATERAL joins
    const activities = await prisma.$queryRaw<UserActivityRow[]>`
      SELECT 
        u.id as "userId",
        att."id" as "attendanceId",
        att."startTime" as "attendanceStartTime",
        att."lastHeartbeatAt" as "lastHeartbeatAt",
        loc."deviceTime" as "lastLocationTime",
        loc."latitude" as "lastLatitude",
        loc."longitude" as "lastLongitude"
      FROM "User" u
      LEFT JOIN LATERAL (
        SELECT a."id", a."startTime", a."lastHeartbeatAt"
        FROM "Attendance" a
        WHERE a."userId" = u.id AND a."organizationId" = ${authUser.organizationId} AND a."endTime" IS NULL
        ORDER BY a."startTime" DESC
        LIMIT 1
      ) att ON true
      LEFT JOIN LATERAL (
        SELECT l."deviceTime", l."latitude", l."longitude"
        FROM "Location" l
        WHERE l."userId" = u.id AND l."organizationId" = ${authUser.organizationId}
        ORDER BY l."deviceTime" DESC
        LIMIT 1
      ) loc ON true
      WHERE u.id IN (${Prisma.join(userIds)})
    `;

    const activityMap = new Map<string, UserActivityRow>();
    for (const act of activities) {
      activityMap.set(act.userId, act);
    }

    const io = getIo();
    let onlineCount = 0;

    const items = users.map((u) => {
      const userRoom = io?.sockets?.adapter?.rooms?.get(`org:${authUser.organizationId}:user:${u.id}`);
      const socketCount = userRoom ? userRoom.size : 0;
      const isSocketConnected = socketCount > 0;
      if (isSocketConnected) onlineCount++;

      const act = activityMap.get(u.id);
      const userEffectiveRole = roleCode(u);

      return {
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        employeeCode: u.employeeCode ? u.employeeCode.toUpperCase() : null,
        role: userEffectiveRole,
        department: u.department,
        avatarUrl: u.avatarUrl,
        sessionsRevokedAt: u.sessionsRevokedAt,
        isSocketConnected,
        socketCount,
        activeShift: act?.attendanceId
          ? {
              id: act.attendanceId,
              startTime: act.attendanceStartTime,
              lastHeartbeatAt: act.lastHeartbeatAt
            }
          : null,
        lastLocation: act?.lastLocationTime
          ? {
              deviceTime: act.lastLocationTime,
              latitude: act.lastLatitude,
              longitude: act.lastLongitude
            }
          : null,
        isSelf: u.id === authUser.id,
        isTargetIt: userEffectiveRole === 'IT'
      };
    });

    // Sort: online socket first, then open shift, then alphabetical username
    items.sort((a, b) => {
      if (a.isSocketConnected !== b.isSocketConnected) {
        return a.isSocketConnected ? -1 : 1;
      }
      const aShift = !!a.activeShift;
      const bShift = !!b.activeShift;
      if (aShift !== bShift) {
        return aShift ? -1 : 1;
      }
      return a.username.localeCompare(b.username);
    });

    return res.json({
      data: items,
      total: items.length,
      onlineCount
    });
  } catch (error) {
    console.error('[sessions] Error getting active sessions:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * POST /api/v1/admin/sessions/:userId/revoke
 * Exclusive to IT role: Force logout an active user.
 * Guards: Cannot revoke self (400), cannot revoke IT accounts (403), target must belong to same org (404).
 */
export const revokeSession = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (!authUser || !authUser.organizationId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (authUser.role !== 'IT') {
      return res.status(403).json({ error: 'Chỉ có vai trò IT mới có quyền buộc đăng xuất phiên' });
    }

    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ error: 'Mã người dùng không hợp lệ' });
    }

    // 1. Cannot force logout self
    if (userId === authUser.id) {
      return res.status(400).json({ error: 'Không thể tự buộc đăng xuất chính mình' });
    }

    // 2. Target must exist in the same organization
    const targetUser = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: authUser.organizationId
      },
      include: { rbacRole: true }
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng trong tổ chức' });
    }

    // 3. Cannot force logout another IT account
    const targetRole = roleCode(targetUser);
    if (targetRole === 'IT') {
      return res.status(403).json({ error: 'Không được phép buộc đăng xuất tài khoản IT khác' });
    }

    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const reason = rawReason ? rawReason.slice(0, 200) : 'Quản trị viên IT buộc đăng xuất';

    const now = new Date();

    // 4. Update sessionsRevokedAt in database
    await prisma.user.update({
      where: { id: userId },
      data: { sessionsRevokedAt: now }
    });

    // 5. Invalidate auth user cache immediately
    invalidateAuthUserCache(userId);

    // 6. Emit force_logout and disconnect all active sockets of user
    socketService.disconnectUserSockets(authUser.organizationId, userId);

    // 7. Record AuditLog USER_FORCE_LOGOUT in background
    logAuditEvent({
      req,
      action: 'USER_FORCE_LOGOUT',
      resourceType: 'User',
      resourceId: userId,
      metadata: {
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        reason
      }
    });

    return res.json({
      success: true,
      message: `Đã buộc đăng xuất tài khoản @${targetUser.username}`,
      revokedAt: now.toISOString()
    });
  } catch (error) {
    console.error('[sessions] Error revoking user session:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
