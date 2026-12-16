import { prisma } from '../db';
import { socketService } from '../services/SocketService';
import { isPausedAt } from '../services/DeveloperGpsPrivacy';
import { AttendanceStatus } from '@prisma/client';
import { LUNCH_PRIVACY_REASON, privacyDay, planOf, ShiftWindow } from './shiftPrivacy';

export interface ExpiredShiftCandidate {
  id: string;
  userId: string;
  organizationId?: string | null;
  startTime: Date;
  endTime?: Date | null;
  status?: AttendanceStatus | string | null;
  overtimeStart?: Date | null;
  shiftPlan?: unknown;
  user?: {
    fullName?: string | null;
    username?: string | null;
    departmentId?: string | null;
    teamId?: string | null;
  } | null;
}

/**
 * Tính mốc kết thúc tự động 17:30:00 (giờ VN, UTC+7) của ngày bắt đầu ca.
 */
export function getShiftAutoEndCutoff(startTime: Date, plan?: ShiftWindow | null): Date {
  // B116: an assigned shift closes itself 30 min after its own end.
  if (plan) return new Date(privacyDay(startTime, plan).end);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = formatter.format(startTime); // Định dạng YYYY-MM-DD
  return new Date(`${dateStr}T17:30:00.000+07:00`);
}

/**
 * Tính mốc kết thúc tự động tối đa cho ca tăng ca (mặc định 22:00:00 UTC+7 ngày bắt đầu ca).
 * Cấu hình qua env OVERTIME_MAX_CUTOFF_HOUR (default: 22).
 */
export function getShiftOvertimeCutoff(startTime: Date, plan?: ShiftWindow | null): Date {
  return new Date(privacyDay(startTime, plan).overtimeEnd);
}

/** Mốc tự đóng ca: 22:00 nếu ca đã đăng ký tăng ca (có overtimeStart), ngược lại 17:30 (ca được gán: giờ ra + 30 phút). */
function getShiftExpiryCutoff(attendance: { startTime: Date; overtimeStart?: Date | null; shiftPlan?: unknown }): Date {
  const plan = planOf(attendance.shiftPlan);
  return attendance.overtimeStart ? getShiftOvertimeCutoff(attendance.startTime, plan) : getShiftAutoEndCutoff(attendance.startTime, plan);
}

/**
 * Kiểm tra xem thời điểm hiện tại có nằm trong cửa sổ đăng ký tăng ca hay không.
 * Cửa sổ: 17:00:00 đến 17:29:59 (giờ UTC+7) của ngày bắt đầu ca.
 * Cấu hình qua env OVERTIME_START_WINDOW_MIN (mặc định: 30 phút trước 17:30).
 */
export function isWithinOvertimeWindow(now: Date = new Date(), shiftStartTime: Date = new Date(), plan?: ShiftWindow | null): boolean {
  const cutoff1730 = getShiftAutoEndCutoff(shiftStartTime, plan); // ca được gán: 30 phút trước mốc tự đóng
  const windowMinutes = parseInt(process.env.OVERTIME_START_WINDOW_MIN || '30', 10);
  const windowStart = new Date(cutoff1730.getTime() - windowMinutes * 60 * 1000);

  return now.getTime() >= windowStart.getTime() && now.getTime() < cutoff1730.getTime();
}

/**
 * Kiểm tra xem ca làm việc đã vượt quá mốc hết hạn tự động hay chưa.
 * - Ca thường (ACTIVE / ON_BREAK): Hết hạn lúc 17:30:00 (nếu startTime < 17:30).
 * - Ca tăng ca (OVERTIME): hết hạn lúc 22:00 (OVERTIME_MAX_CUTOFF_HOUR) — quyết định chủ sản phẩm 2026-11-03.
 */
export function isShiftExpired(
  startTime: Date,
  now: Date = new Date(),
  status?: AttendanceStatus | string | null,
  plan?: ShiftWindow | null
): boolean {
  if (startTime.getTime() >= getShiftAutoEndCutoff(startTime, plan).getTime()) {
    return false;
  }
  const cutoffTime = status === 'OVERTIME' ? getShiftOvertimeCutoff(startTime, plan) : getShiftAutoEndCutoff(startTime, plan);
  return now.getTime() >= cutoffTime.getTime();
}

export interface CloseShiftParams {
  attendanceId: string;
  endTime: Date;
  endEventId?: string | null;
  endLatitude?: number | null;
  endLongitude?: number | null;
  endAccuracy?: number | null;
  /** The shift's stored plan copy: an automatic lunch pause ends at that plan's break end instead of 13:00. */
  plan?: ShiftWindow | null;
}

/**
 * HÀM DUY NHẤT ĐÓNG CA TRONG TRANSACTION
 * Dùng cho: endShift (người dùng bấm), closeExpiredShift (tự động khi truy vấn), và autoCheckoutJob (cron).
 * Đảm bảo bất biến: endTime != null <=> status == 'ENDED'
 * Tự động đóng tất cả các AttendanceBreak còn mở (endTime == null) bằng chính endTime của ca.
 */
export async function closeShiftInTransaction(params: CloseShiftParams): Promise<boolean> {
  return await prisma.$transaction(async (tx) => {
    const owner = params.endLatitude != null || params.endLongitude != null ? await tx.attendance.findUnique({ where: { id: params.attendanceId }, select: { userId: true, organizationId: true } }) : null;
    if (owner && (params.endLatitude != null || params.endLongitude != null)) {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${owner.userId} AND "organizationId" = ${owner.organizationId} FOR UPDATE`;
      const events = await tx.auditLog.findMany({ where: { organizationId: owner.organizationId, actorUserId: owner.userId, resourceType: 'DeveloperGpsPrivacy', resourceId: owner.userId, action: { in: ['DEV_GPS_PAUSE', 'DEV_GPS_RESUME'] } }, orderBy: [{ timestamp: 'asc' }, { id: 'asc' }], select: { action: true, timestamp: true } });
      if (events.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(events, params.endTime.getTime())) params = { ...params, endLatitude: null, endLongitude: null, endAccuracy: null };
    }
    const automaticLunch = await tx.attendanceBreak.findMany({ where: { attendanceId: params.attendanceId, endTime: null, reason: LUNCH_PRIVACY_REASON } });
    for (const pause of automaticLunch) {
      const end = Math.max(pause.startTime.getTime(), Math.min(params.endTime.getTime(), privacyDay(pause.startTime, params.plan).afternoon));
      await tx.attendanceBreak.updateMany({ where: { id: pause.id, endTime: null }, data: { endTime: new Date(end) } });
    }
    // 1. Đóng mọi break còn đang mở của ca này
    await tx.attendanceBreak.updateMany({
      where: {
        attendanceId: params.attendanceId,
        endTime: null,
      },
      data: {
        endTime: params.endTime,
      },
    });

    // 2. Cập nhật Attendance: endTime, status = ENDED, toạ độ kết thúc
    const updateResult = await tx.attendance.updateMany({
      where: {
        id: params.attendanceId,
        endTime: null,
      },
      data: {
        endTime: params.endTime,
        status: 'ENDED',
        endEventId: params.endEventId || undefined,
        endLatitude: params.endLatitude ?? null,
        endLongitude: params.endLongitude ?? null,
        endAccuracy: params.endAccuracy ?? null,
      },
    });

    return updateResult.count > 0;
  });
}

/**
 * Hàm dùng chung đóng ca đã hết hạn tự động: 17:30:00, hoặc 22:00:00 nếu ca đã đăng ký tăng ca (overtimeStart).
 * - Idempotent: Sử dụng closeShiftInTransaction.
 * - endLatitude/Longitude/Accuracy = null.
 * - Ca có startTime >= 17:30 ngày bắt đầu không thuộc OT được giữ nguyên.
 * - Phát socket END_SHIFT tới Admin scope nếu ca vừa được đóng.
 */
export async function closeExpiredShift(
  attendance: ExpiredShiftCandidate,
  now: Date = new Date()
): Promise<{ closed: boolean; cutoffTime: Date }> {
  // Nếu ca đã có endTime thì không làm gì
  if (attendance.endTime !== null && attendance.endTime !== undefined) {
    return { closed: false, cutoffTime: getShiftExpiryCutoff(attendance) };
  }

  // Ca thường có startTime >= 17:30 (ca được gán: >= giờ ra + 30 phút) của ngày bắt đầu: không bị đóng cưỡng chế
  const plan = planOf(attendance.shiftPlan);
  if (attendance.startTime.getTime() >= getShiftAutoEndCutoff(attendance.startTime, plan).getTime()) {
    return { closed: false, cutoffTime: getShiftAutoEndCutoff(attendance.startTime, plan) };
  }

  const cutoffTime = getShiftExpiryCutoff(attendance);

  // Chưa đến mốc hết hạn
  if (now.getTime() < cutoffTime.getTime()) {
    return { closed: false, cutoffTime };
  }

  // Thực hiện đóng ca qua transaction nguyên tử
  const wasClosed = await closeShiftInTransaction({
    attendanceId: attendance.id,
    endTime: cutoffTime,
    endLatitude: null,
    endLongitude: null,
    endAccuracy: null,
    ...(plan ? { plan } : {}),
  });

  // Luôn cập nhật lại in-memory object để caller biết ca đã kết thúc
  attendance.endTime = cutoffTime;
  attendance.status = 'ENDED';

  if (wasClosed) {
    // Thu thập thông tin phát socket tới admin
    let orgId = attendance.organizationId;
    let userName = attendance.user?.fullName || attendance.user?.username;
    let deptId = attendance.user?.departmentId;
    let teamId = attendance.user?.teamId;

    if (!orgId || !userName) {
      try {
        const u = await prisma.user.findUnique({
          where: { id: attendance.userId },
          select: { organizationId: true, fullName: true, username: true, departmentId: true, teamId: true },
        });
        if (u) {
          orgId = orgId || u.organizationId;
          userName = userName || u.fullName || u.username;
          deptId = deptId || u.departmentId;
          teamId = teamId || u.teamId;
        }
      } catch (err) {
        console.error('[closeExpiredShift] Failed to fetch user info for socket emit:', err);
      }
    }

    if (orgId) {
      try {
        socketService.emitToAuthorizedScope(
          'new_activity',
          {
            id: attendance.id + '_end',
            userId: attendance.userId,
            userName: userName || 'Employee',
            type: 'END_SHIFT',
            timestamp: cutoffTime,
          },
          orgId,
          attendance.userId,
          deptId,
          teamId
        );
      } catch (sockErr) {
        console.error('[closeExpiredShift] Failed to emit socket event:', sockErr);
      }
    }

    return { closed: true, cutoffTime };
  }

  return { closed: false, cutoffTime };
}
