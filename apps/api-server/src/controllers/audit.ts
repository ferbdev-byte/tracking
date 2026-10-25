import { isDeveloper } from '../utils/developerAccess';
import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

/**
 * Business actions visible to ADMIN, SUPER_ADMIN, IT
 */
const BUSINESS_ACTIONS = [
  'LEAVE_APPROVE',
  'LEAVE_REJECT',
  'LEAVE_BULK_APPROVED',
  'LEAVE_BULK_REJECTED',
  'GEOFENCE_CREATE',
  'GEOFENCE_UPDATE',
  'GEOFENCE_DELETE'
];

/**
 * Account management actions visible to SUPER_ADMIN and IT (excluding USER_PASSWORD_RESET for SUPER_ADMIN)
 */
const ACCOUNT_ACTIONS = [
  'USER_CREATE',
  'USER_LOCK',
  'USER_UNLOCK',
  'USER_ROLE_CHANGE',
  'USER_DELETE'
];

/**
 * RAM Cache for IT User IDs per organization (TTL: 60 seconds)
 */
interface CacheEntry {
  ids: string[];
  expiresAt: number;
}
const itUserIdsCache = new Map<string, CacheEntry>();

async function getItUserIdsCached(organizationId: string): Promise<string[]> {
  const now = Date.now();
  const cached = itUserIdsCache.get(organizationId);
  if (cached && cached.expiresAt > now) {
    return cached.ids;
  }

  const itUsers = await prisma.user.findMany({
    where: {
      organizationId,
      OR: [
        { role: 'IT' },
        { rbacRole: { name: 'IT' } }
      ]
    },
    select: { id: true }
  });

  const ids = itUsers.map((u) => u.id);
  itUserIdsCache.set(organizationId, {
    ids,
    expiresAt: now + 60 * 1000 // 60s cache
  });
  return ids;
}

/**
 * Generate 1-line friendly summary in Vietnamese from action and metadata
 */
function generateSummary(action: string, metadata: any): string {
  if (!metadata || typeof metadata !== 'object') {
    switch (action) {
      case 'USER_CREATE': return 'Tạo tài khoản mới';
      case 'USER_LOCK': return 'Khóa tài khoản';
      case 'USER_UNLOCK': return 'Mở khóa tài khoản';
      case 'USER_ROLE_CHANGE': return 'Đổi vai trò tài khoản';
      case 'USER_PASSWORD_RESET': return 'Đặt lại mật khẩu tài khoản';
      case 'USER_DELETE': return 'Xóa tài khoản';
      case 'LEAVE_APPROVE': return 'Duyệt đơn nghỉ phép';
      case 'LEAVE_REJECT': return 'Từ chối đơn nghỉ phép';
      case 'LEAVE_BULK_APPROVED': return 'Duyệt hàng loạt đơn';
      case 'LEAVE_BULK_REJECTED': return 'Từ chối hàng loạt đơn';
      case 'GEOFENCE_CREATE': return 'Tạo vùng chấm công';
      case 'GEOFENCE_UPDATE': return 'Cập nhật vùng chấm công';
      case 'GEOFENCE_DELETE': return 'Xóa vùng chấm công';
      case 'USER_FORCE_LOGOUT': return 'Buộc đăng xuất tài khoản';
      default: return action;
    }
  }

  const target = metadata.username || metadata.targetUsername ? `@${metadata.username || metadata.targetUsername}` : (metadata.fullName || '');

  switch (action) {
    case 'USER_CREATE':
      return target ? `Tạo tài khoản ${target}` : 'Tạo tài khoản mới';
    case 'USER_LOCK':
      return target ? `Khóa tài khoản ${target}` : 'Khóa tài khoản';
    case 'USER_UNLOCK':
      return target ? `Mở khóa tài khoản ${target}` : 'Mở khóa tài khoản';
    case 'USER_ROLE_CHANGE':
      return target ? `Đổi vai trò tài khoản ${target}` : 'Đổi vai trò tài khoản';
    case 'USER_PASSWORD_RESET':
      return target ? `Đặt lại mật khẩu tài khoản ${target}` : 'Đặt lại mật khẩu tài khoản';
    case 'USER_DELETE':
      return target ? `Xóa tài khoản ${target}` : 'Xóa tài khoản';
    case 'USER_FORCE_LOGOUT':
      return target 
        ? `Buộc đăng xuất tài khoản ${target}${metadata.reason ? ` (${metadata.reason})` : ''}` 
        : `Buộc đăng xuất tài khoản${metadata.reason ? ` (${metadata.reason})` : ''}`;
    case 'LEAVE_APPROVE':
      return metadata.leaveType ? `Duyệt đơn nghỉ phép (${metadata.leaveType})` : 'Duyệt đơn nghỉ phép';
    case 'LEAVE_REJECT':
      return metadata.rejectReason
        ? `Từ chối đơn nghỉ phép: ${metadata.rejectReason}`
        : 'Từ chối đơn nghỉ phép';
    case 'LEAVE_BULK_APPROVED':
      return `Duyệt ${metadata.count ?? 'nhiều'} đơn`;
    case 'LEAVE_BULK_REJECTED':
      return `Từ chối ${metadata.count ?? 'nhiều'} đơn`;
    case 'GEOFENCE_CREATE':
      return metadata.name ? `Tạo vùng chấm công "${metadata.name}"` : 'Tạo vùng chấm công';
    case 'GEOFENCE_UPDATE':
      return metadata.name ? `Cập nhật vùng chấm công "${metadata.name}"` : 'Cập nhật vùng chấm công';
    case 'GEOFENCE_DELETE':
      return metadata.name ? `Xóa vùng chấm công "${metadata.name}"` : 'Xóa vùng chấm công';
    default:
      return action;
  }
}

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
 * 3-tier Role-based Access Control: IT > SUPER_ADMIN > ADMIN
 */
export const getAuditLogs = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (!authUser || !authUser.organizationId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userRole = authUser.role;
    if (!['IT', 'SUPER_ADMIN', 'ADMIN'].includes(userRole)) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập nhật ký thao tác' });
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

    const emptyResponse = {
      data: [],
      pagination: {
        limit: parsedLimit,
        hasMore: false,
        nextCursor: null
      }
    };

    // Determine allowed actions based on role
    let allowedActions: string[] | null = null;
    if (userRole === 'SUPER_ADMIN') {
      allowedActions = [...BUSINESS_ACTIONS, ...ACCOUNT_ACTIONS];
    } else if (userRole === 'ADMIN') {
      allowedActions = [...BUSINESS_ACTIONS];
    }

    const where: any = {
      organizationId: authUser.organizationId,
      timestamp: {
        gte: dateRange.fromDate,
        lte: dateRange.toDate
      }
    };

    const requestedAction =
      typeof action === 'string' && action.trim() && action.trim() !== 'ALL'
        ? action.trim()
        : null;

    const requestedActorId =
      typeof actorId === 'string' && actorId.trim() && actorId.trim() !== 'ALL'
        ? actorId.trim()
        : null;

    if (userRole === 'IT') {
      // IT: Maximum authority, can view all actions and all actors (including IT)
      if (requestedAction) {
        where.action = requestedAction;
      }
      if (requestedActorId) {
        where.actorUserId = requestedActorId;
      }
    } else {
      // SUPER_ADMIN and ADMIN:
      // 1. Check action filter intersection
      if (requestedAction) {
        if (!allowedActions!.includes(requestedAction)) {
          // Out of allowed actions scope -> return empty, never leak data
          return res.json(emptyResponse);
        }
        where.action = requestedAction;
      } else {
        where.action = { in: allowedActions! };
      }

      // 2. Fetch IT accounts to exclude (RAM cached 60s)
      const itUserIds = await getItUserIdsCached(authUser.organizationId);

      // 3. Check actor filter intersection
      if (requestedActorId) {
        if (itUserIds.includes(requestedActorId)) {
          // Requesting IT actor logs -> return empty, never leak data
          return res.json(emptyResponse);
        }
        where.actorUserId = requestedActorId;
      } else {
        if (itUserIds.length > 0) {
          where.actorUserId = { notIn: itUserIds };
        }
      }
    }

    const developerViewer = isDeveloper(authUser) ? await prisma.user.findUnique({ where: { id: authUser.id }, include: { rbacRole: true } }) : null;
    const canReadDeveloperAudit = !!developerViewer?.isActive && developerViewer.organizationId === authUser.organizationId &&
      isDeveloper({ id: developerViewer.id, username: developerViewer.username, role: developerViewer.rbacRole?.name || developerViewer.role }) &&
      (!developerViewer.sessionsRevokedAt || (req.user?.iat !== undefined && Math.floor(developerViewer.sessionsRevokedAt.getTime() / 1000) <= req.user.iat));
    if (!canReadDeveloperAudit) {
      where.AND = [{ action: { not: { startsWith: 'DEV_' } } }];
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

    const isIt = userRole === 'IT';

    const formatted = items.map((log) => {
      const parsedMeta = safeParseMetadata(log.metadata);
      const summary = generateSummary(log.action, parsedMeta);

      return {
        id: log.id,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        timestamp: log.timestamp,
        ipAddress: isIt ? log.ipAddress : null,
        metadata: isIt ? parsedMeta : null,
        summary,
        actor: log.actor
          ? {
              id: log.actor.id,
              username: log.actor.username,
              fullName: log.actor.fullName,
              role: log.actor.role,
              avatarUrl: log.actor.avatarUrl
            }
          : null
      };
    });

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
