import { prisma } from '../db';
import { socketService } from '../services/SocketService';

export interface ExpiredShiftCandidate {
  id: string;
  userId: string;
  organizationId?: string;
  startTime: Date;
  endTime?: Date | null;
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
export function getShiftAutoEndCutoff(startTime: Date): Date {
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
 * Kiểm tra xem ca làm việc đã vượt quá mốc 17:30 (giờ VN) của ngày bắt đầu hay chưa.
 * Lưu ý: Ca bắt đầu tại hoặc sau 17:30 của chính ngày đó sẽ KHÔNG tính là hết hạn (dành cho tăng ca/sau giờ).
 */
export function isShiftExpired(startTime: Date, now: Date = new Date()): boolean {
  const cutoffTime = getShiftAutoEndCutoff(startTime);
  if (startTime.getTime() >= cutoffTime.getTime()) {
    return false;
  }
  return now.getTime() >= cutoffTime.getTime();
}

/**
 * Hàm dùng chung đóng ca đã hết hạn lúc 17:30:00 ngày bắt đầu.
 * - Idempotent: Dùng updateMany với điều kiện { id, endTime: null }.
 * - endLatitude/Longitude/Accuracy = null.
 * - Ca có startTime >= 17:30 ngày bắt đầu được giữ nguyên (dành cho ca mở sau giờ/tăng ca).
 * - Phát socket END_SHIFT tới Admin scope nếu ca vừa được đóng.
 */
export async function closeExpiredShift(
  attendance: ExpiredShiftCandidate,
  now: Date = new Date()
): Promise<{ closed: boolean; cutoffTime: Date }> {
  const cutoffTime = getShiftAutoEndCutoff(attendance.startTime);

  // Nếu ca đã có endTime hoặc chưa đến mốc 17:30 ngày bắt đầu thì không làm gì
  if (attendance.endTime !== null && attendance.endTime !== undefined) {
    return { closed: false, cutoffTime };
  }

  // Ca có startTime >= 17:30 của ngày bắt đầu: không bị đóng cưỡng chế
  if (attendance.startTime.getTime() >= cutoffTime.getTime()) {
    return { closed: false, cutoffTime };
  }

  if (now.getTime() < cutoffTime.getTime()) {
    return { closed: false, cutoffTime };
  }

  // Idempotent database update: chỉ cập nhật nếu endTime vẫn đang là null
  const updateResult = await prisma.attendance.updateMany({
    where: {
      id: attendance.id,
      endTime: null,
    },
    data: {
      endTime: cutoffTime,
      endLatitude: null,
      endLongitude: null,
      endAccuracy: null,
    },
  });

  // Luôn cập nhật lại in-memory object để caller biết endTime đã được xác lập
  attendance.endTime = cutoffTime;

  if (updateResult.count > 0) {
    // Thu thập đủ thông tin để phát socket tới admin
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
