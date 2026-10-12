import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

/**
 * Safely parse JSON metadata; if malformed or non-JSON, return raw string
 */
function safeParseMetadata(raw: string | null): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Parse and validate date range in Vietnam timezone (+07:00), max 90 days
 */
function parseVietnamDateRange(fromQuery?: any, toQuery?: any): { fromDate: Date; toDate: Date } {
  const now = new Date();
  const vnOffsetMs = 7 * 60 * 60 * 1000;

  let toDate: Date;
  let fromDate: Date;

  if (toQuery && typeof toQuery === 'string' && toQuery.trim()) {
    const trimmed = toQuery.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      toDate = new Date(`${trimmed}T23:59:59.999+07:00`);
    } else {
      toDate = new Date(trimmed);
    }
  } else {
    const vnNow = new Date(now.getTime() + vnOffsetMs);
    const y = vnNow.getUTCFullYear();
    const m = String(vnNow.getUTCMonth() + 1).padStart(2, '0');
    const d = String(vnNow.getUTCDate()).padStart(2, '0');
    toDate = new Date(`${y}-${m}-${d}T23:59:59.999+07:00`);
  }

  if (fromQuery && typeof fromQuery === 'string' && fromQuery.trim()) {
    const trimmed = fromQuery.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      fromDate = new Date(`${trimmed}T00:00:00.000+07:00`);
    } else {
      fromDate = new Date(trimmed);
    }
  } else {
    // Default: 7 days before toDate
    const targetTime = toDate.getTime() - 7 * 24 * 60 * 60 * 1000;
    const vnFrom = new Date(targetTime + vnOffsetMs);
    const y = vnFrom.getUTCFullYear();
    const m = String(vnFrom.getUTCMonth() + 1).padStart(2, '0');
    const d = String(vnFrom.getUTCDate()).padStart(2, '0');
    fromDate = new Date(`${y}-${m}-${d}T00:00:00.000+07:00`);
  }

  if (isNaN(fromDate.getTime())) {
    throw new Error('Định dạng ngày bắt đầu (from) không hợp lệ (YYYY-MM-DD)');
  }
  if (isNaN(toDate.getTime())) {
    throw new Error('Định dạng ngày kết thúc (to) không hợp lệ (YYYY-MM-DD)');
  }
  if (fromDate.getTime() > toDate.getTime()) {
    throw new Error('Ngày bắt đầu không được lớn hơn ngày kết thúc');
  }

  // 90 days limit (+86400000ms for full end-of-day tolerance)
  const maxRangeMs = 90 * 24 * 60 * 60 * 1000 + 86400000;
  if (toDate.getTime() - fromDate.getTime() > maxRangeMs) {
    throw new Error('Khoảng thời gian tra cứu không được vượt quá 90 ngày');
  }

  return { fromDate, toDate };
}

/**
 * GET /api/v1/admin/audit-logs
 * Protected by requirePermission('system.manage')
 */
export const getAuditLogs = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (!authUser || !authUser.organizationId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { from, to, action, actorId, cursor, limit } = req.query;

    let dateRange: { fromDate: Date; toDate: Date };
    try {
      dateRange = parseVietnamDateRange(from, to);
    } catch (valErr: any) {
      return res.status(400).json({ error: valErr.message });
    }

    const parsedLimit = Math.min(
      Math.max(parseInt(limit as string, 10) || 20, 1),
      100
    );

    const where: any = {
      organizationId: authUser.organizationId,
      timestamp: {
        gte: dateRange.fromDate,
        lte: dateRange.toDate
      }
    };

    if (action && typeof action === 'string' && action.trim()) {
      where.action = action.trim();
    }

    if (actorId && typeof actorId === 'string' && actorId.trim()) {
      where.actorUserId = actorId.trim();
    }

    // 1 DB READ: Single query using [organizationId, timestamp] index + stable cursor on id
    const cursorStr = cursor && typeof cursor === 'string' && cursor.trim() ? cursor.trim() : undefined;

    const logs = await prisma.auditLog.findMany({
      where,
      take: parsedLimit + 1,
      cursor: cursorStr ? { id: cursorStr } : undefined,
      skip: cursorStr ? 1 : 0,
      orderBy: [
        { timestamp: 'desc' },
        { id: 'desc' }
      ],
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            fullName: true,
            role: true,
            avatarUrl: true
          }
        }
      }
    });

    const hasMore = logs.length > parsedLimit;
    const items = hasMore ? logs.slice(0, parsedLimit) : logs;
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;

    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'IT'].includes(authUser.role);

    const formatted = items.map((log) => ({
      id: log.id,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      timestamp: log.timestamp,
      ipAddress: isAdmin ? log.ipAddress : null,
      metadata: safeParseMetadata(log.metadata),
      actor: log.actor
        ? {
            id: log.actor.id,
            username: log.actor.username,
            fullName: log.actor.fullName,
            role: log.actor.role,
            avatarUrl: log.actor.avatarUrl
          }
        : null
    }));

    res.json({
      data: formatted,
      pagination: {
        limit: parsedLimit,
        hasMore,
        nextCursor
      }
    });
  } catch (error) {
    console.error('[audit] Error querying audit logs:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
