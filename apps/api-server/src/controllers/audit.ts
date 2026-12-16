import { isDeveloper } from '../utils/developerAccess';
import { roleCode } from '../utils/roleCode';
import { PAYROLL_AUDIT_ACTIONS, FINANCIAL_AUDIT_PREFIXES, isFinancialAuditAction } from '../utils/payrollAudit';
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
  'GEOFENCE_DELETE',
  // B116 GĐ3: hoạt động phòng, đội, việc, báo cáo ngày
  'DEPARTMENT_CREATE',
  'DEPARTMENT_UPDATE',
  'DEPARTMENT_DELETE',
  'TEAM_CREATE',
  'TEAM_UPDATE',
  'TEAM_DELETE',
  'TASK_ASSIGN',
  'TASK_STATUS',
  'DAILY_REPORT_SAVE'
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

/** Mobile support reports: SUPER_ADMIN and IT are the recipients, so both can audit them. */
const SUPPORT_ACTIONS = ['SUPPORT_REPORT'];
/** Logins and settings changes (B116): SUPER_ADMIN and IT. */
const SECURITY_ACTIONS =['AUTH_LOGIN', 'AUTH_LOGIN_FAILED', 'SETTINGS_UPDATE', 'AUTH_TOTP_FAILED', 'AUTH_TOTP_ENABLE', 'AUTH_TOTP_DISABLE', 'AUTH_TOTP_RECOVERY_RENEW', 'AUTH_TOTP_RESET'];
/** Labels shared with controllers/support.ts (kept here so audit does not load the push SDK). */
export const SUPPORT_CATEGORY_LABELS = { BUG: 'Báo lỗi', FEEDBACK: 'Góp ý', ACCOUNT: 'Tài khoản', OTHER: 'Hỗ trợ khác' } as const;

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
      case 'DATA_RETENTION_PURGE': return 'Xóa dữ liệu vị trí cũ';
      case 'PAYROLL_ITEM_MANUAL_OVERRIDE': return 'Chỉnh tay khoản mục lương';
      case 'PAYROLL_ITEM_OVERRIDE_RESET': return 'Đặt lại khoản mục lương về giá trị tự động';
      case 'PAYROLL_SALARY_SLIP_SAVE': return 'Lưu phiếu lương';
      case 'PAYROLL_SALARY_FILE_ASSIGN': return 'Gán file phiếu lương';
      case 'PAYROLL_SALARY_FILE_REPLACE': return 'Thay file phiếu lương';
      case 'PAYROLL_PERIOD_PUBLISH_SALARY': return 'Phát hành phiếu lương';
      case 'PAYROLL_PERIOD_PUBLISH': return 'Phát hành bảng công';
      case 'PAYROLL_PERIOD_REVOKE': return 'Thu hồi bảng công';
      case 'PAYROLL_PERIOD_REOPEN': return 'Mở lại bảng công';
      case 'ACCOUNTING_PARTY_CREATE': return 'Thêm đối tượng vào danh mục kế toán';
      case 'ACCOUNTING_PARTY_UPDATE': return 'Sửa đối tượng trong danh mục kế toán';
      case 'ACCOUNTING_ACCOUNT_CREATE': return 'Thêm tài khoản/quỹ vào danh mục kế toán';
      case 'ACCOUNTING_ACCOUNT_UPDATE': return 'Sửa tài khoản/quỹ trong danh mục kế toán';
      case 'ACCOUNTING_BANK_IMPORT': return 'Nhập sao kê ngân hàng';
      case 'BANK_CONNECTION_CREATE': return 'Tạo kết nối ngân hàng (chờ chủ tài khoản cấp quyền)';
      case 'BANK_CONNECTION_ACTIVATE': return 'Kích hoạt kết nối ngân hàng';
      case 'BANK_CONNECTION_PAUSE': return 'Tạm dừng kết nối ngân hàng';
      case 'BANK_CONNECTION_RESUME': return 'Bật lại kết nối ngân hàng';
      case 'BANK_CONNECTION_REVOKE': return 'Thu hồi kết nối ngân hàng';
      case 'BANK_CONNECTION_SHARE_SCOPE': return 'Đổi phạm vi chia sẻ giao dịch ngân hàng';
      case 'BANK_CONNECTION_VERIFY_LIVE': return 'Xác minh kết nối ngân hàng với giao dịch thật';
      case 'BANK_FUNDING_CONFIRM': return 'Xác nhận tiền nạp (ghép hai giao dịch)';
      case 'BANK_FUNDING_REJECT': return 'Gỡ liên kết tiền nạp';
      case 'ACCOUNTING_BANK_CLASSIFY': return 'Phân loại giao dịch sao kê';
      case 'PAYROLL_ADJUSTMENT_REQUEST': return 'Yêu cầu điều chỉnh phiếu lương đã phát hành';
      case 'PAYROLL_ADJUSTMENT_APPROVE': return 'Duyệt điều chỉnh phiếu lương';
      case 'PAYROLL_ADJUSTMENT_REJECT': return 'Từ chối điều chỉnh phiếu lương';
      case 'PAYROLL_ADJUSTMENT_CANCEL': return 'Hủy yêu cầu điều chỉnh phiếu lương';
      case 'SUPPORT_REPORT': return 'Gửi báo cáo hỗ trợ / báo lỗi';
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
    case 'DATA_RETENTION_PURGE':
      return `Xóa ${metadata.deletedCount ?? 0} bản ghi vị trí cũ hơn ${metadata.days ?? '?'} ngày`;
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
    case 'ACCOUNTING_SPEND_LIMIT':
      return `Đổi mức chi phải duyệt: ${Number(metadata.before || 0).toLocaleString('vi-VN')} đ thành ${Number(metadata.after || 0).toLocaleString('vi-VN')} đ`;
    case 'ACCOUNTING_BIG_SPEND_OK':
      return 'Duyệt khoản chi lớn trên sao kê ACB';
    case 'SUPPORT_REPORT': {
      const label = SUPPORT_CATEGORY_LABELS[metadata.category as keyof typeof SUPPORT_CATEGORY_LABELS];
      return label ? `Gửi báo cáo hỗ trợ (${label})` : 'Gửi báo cáo hỗ trợ / báo lỗi';
    }
    case 'DEPARTMENT_CREATE': return `Tạo phòng "${metadata.name ?? ''}"`;
    case 'DEPARTMENT_UPDATE': return `Đổi tên phòng "${metadata.before ?? ''}" thành "${metadata.name ?? ''}"`;
    case 'DEPARTMENT_DELETE': return `Xóa phòng "${metadata.name ?? ''}"`;
    case 'TEAM_CREATE': return metadata.department ? `Tạo đội "${metadata.name ?? ''}" trong phòng "${metadata.department}"` : `Tạo đội "${metadata.name ?? ''}"`;
    case 'TEAM_UPDATE': return `Đổi tên đội "${metadata.before ?? ''}" thành "${metadata.name ?? ''}"`;
    case 'TEAM_DELETE': return `Xóa đội "${metadata.name ?? ''}"`;
    case 'TASK_ASSIGN': return `Giao việc "${metadata.name ?? ''}" cho ${Number(metadata.count) || 1} người`;
    case 'TASK_STATUS': return `Việc "${metadata.name ?? ''}": ${TASK_STATUS_VI[metadata.before] ?? metadata.before ?? ''} → ${TASK_STATUS_VI[metadata.status] ?? metadata.status ?? ''}`;
    case 'DAILY_REPORT_SAVE': return metadata.date ? `Gửi báo cáo ngày ${String(metadata.date).split('-').reverse().join('/')}` : 'Gửi báo cáo ngày';
    case 'AUTH_LOGIN':
    case 'AUTH_LOGIN_FAILED':
    case 'SETTINGS_UPDATE':
    case 'AUTH_TOTP_FAILED':
    case 'AUTH_TOTP_ENABLE':
    case 'AUTH_TOTP_DISABLE':
    case 'AUTH_TOTP_RECOVERY_RENEW':
    case 'AUTH_TOTP_RESET':
      return securitySummary(action, metadata);
    // B116 GĐ1: the keeper's work on the ACB account, readable for the owner
    case 'ACCOUNTING_BANK_IMPORT':
      return `Nhập file ACB: ${Number(metadata.imported) || 0} dòng mới, ${Number(metadata.duplicate) || 0} dòng đã có`;
    case 'ACCOUNTING_BANK_MATCH':
      return 'Ghép dòng ACB với khoản đã ghi';
    case 'ACCOUNTING_BANK_UNMATCH':
      return 'Gỡ ghép dòng ACB';
    default:
      return action;
  }
}

const TASK_STATUS_VI: Record<string, string> = { PENDING: 'Chưa làm', IN_PROGRESS: 'Đang làm', COMPLETED: 'Xong', CANCELLED: 'Huỷ' };

const TOTP_VI: Record<string, string> = {
  AUTH_TOTP_FAILED: 'Đăng nhập sai mã hai lớp',
  AUTH_TOTP_ENABLE: 'Bật mã hai lớp',
  AUTH_TOTP_DISABLE: 'Tắt mã hai lớp',
  AUTH_TOTP_RECOVERY_RENEW: 'Lấy mã khôi phục mới',
  AUTH_TOTP_RESET: 'Gỡ mã hai lớp của người khác',
};

function securitySummary(action: string, metadata: any): string {
  if (action === 'AUTH_LOGIN') return 'Đăng nhập';
  if (action === 'AUTH_LOGIN_FAILED') return 'Đăng nhập sai mật khẩu';
  if (TOTP_VI[action]) return TOTP_VI[action];
  const keys = Array.isArray(metadata?.keys) ? metadata.keys.slice(0, 5).join(', ') : '';
  return keys ? `Đổi cài đặt: ${keys}` : 'Đổi cài đặt';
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
      allowedActions = [...BUSINESS_ACTIONS, ...ACCOUNT_ACTIONS, ...PAYROLL_AUDIT_ACTIONS, ...SUPPORT_ACTIONS, ...SECURITY_ACTIONS];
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
      // IT is technical support: every non-financial action and actor, but never salary/payroll records.
      if (requestedAction) {
        if (isFinancialAuditAction(requestedAction)) return res.json(emptyResponse);
        where.action = requestedAction;
      } else {
        // Exclude by prefix as well as by list: employee self-view rows and future financial actions are covered too.
        where.action = { notIn: PAYROLL_AUDIT_ACTIONS };
        where.NOT = FINANCIAL_AUDIT_PREFIXES.map((prefix) => ({ action: { startsWith: prefix } }));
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
          // IT actor logs stay hidden, except payroll/financial actions the owner must always be able to audit.
          if (requestedAction && !PAYROLL_AUDIT_ACTIONS.includes(requestedAction)) return res.json(emptyResponse);
          if (!requestedAction) where.action = { in: PAYROLL_AUDIT_ACTIONS.filter((a) => allowedActions!.includes(a)) };
        }
        where.actorUserId = requestedActorId;
      } else {
        if (itUserIds.length > 0) {
          // Hide IT's technical activity, but never hide who touched payroll or financial records.
          where.OR = [{ actorUserId: { notIn: itUserIds } }, { action: { in: PAYROLL_AUDIT_ACTIONS } }];
        }
      }
    }

    const developerViewer = isDeveloper(authUser) ? await prisma.user.findUnique({ where: { id: authUser.id }, include: { rbacRole: true } }) : null;
    const canReadDeveloperAudit = !!developerViewer?.isActive && developerViewer.organizationId === authUser.organizationId &&
      isDeveloper({ id: developerViewer.id, username: developerViewer.username, role: roleCode(developerViewer) }) &&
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
        // Before/after values of salary changes are visible to SUPER_ADMIN only for payroll actions.
        metadata: isIt || (userRole === 'SUPER_ADMIN' && PAYROLL_AUDIT_ACTIONS.includes(log.action)) ? parsedMeta : null,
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
