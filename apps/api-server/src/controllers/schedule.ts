import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';

/**
 * Chuyển đổi timestamp sang ngày trong tuần (1 = T2 ... 7 = CN) và số phút từ 00:00 theo múi giờ VN (GMT+7)
 */
export function getVietnamDayOfWeekAndMinute(date: Date): { dayOfWeek: number; minuteOfDay: number } {
  const vnTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const utcDay = vnTime.getUTCDay(); // 0 = CN, 1 = T2 ... 6 = T7
  const dayOfWeek = utcDay === 0 ? 7 : utcDay; // 1 = T2 ... 7 = CN
  const minuteOfDay = vnTime.getUTCHours() * 60 + vnTime.getUTCMinutes();
  return { dayOfWeek, minuteOfDay };
}

/**
 * GET /api/v1/admin/schedule/availability
 * Lấy danh sách giờ rảnh theo tuần của một nhân viên trong tổ chức
 */
export const getWeeklyAvailability = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const userId = (req.query.userId as string) || authUser.id;

    if (!userId) {
      return res.status(400).json({ error: 'Mã nhân viên (userId) là bắt buộc' });
    }

    // Đảm bảo target user tồn tại và thuộc cùng organizationId (chặn truy cập chéo tổ chức)
    const targetUser = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: authUser.organizationId,
      },
      select: { id: true, username: true, fullName: true },
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên trong tổ chức của bạn' });
    }

    const slots = await prisma.weeklyAvailability.findMany({
      where: {
        userId,
        organizationId: authUser.organizationId,
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
    });

    return res.json({
      user: targetUser,
      slots,
    });
  } catch (error) {
    console.error('[schedule] Error fetching availability:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PUT /api/v1/admin/schedule/availability
 * Lưu/thay thế toàn bộ giờ rảnh theo tuần của nhân viên trong một Transaction
 */
export const updateWeeklyAvailability = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { userId, slots } = req.body;

    const targetUserId = userId || authUser.id;

    if (!targetUserId) {
      return res.status(400).json({ error: 'Mã nhân viên (userId) là bắt buộc' });
    }

    if (!Array.isArray(slots)) {
      return res.status(400).json({ error: 'Danh sách khung giờ (slots) phải là một mảng' });
    }

    // Validate target user thuộc organizationId
    const targetUser = await prisma.user.findFirst({
      where: {
        id: targetUserId,
        organizationId: authUser.organizationId,
      },
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên trong tổ chức của bạn' });
    }

    // Validate từng slot
    for (const slot of slots) {
      const { dayOfWeek, startMinute, endMinute } = slot;
      if (typeof dayOfWeek !== 'number' || dayOfWeek < 1 || dayOfWeek > 7) {
        return res.status(400).json({ error: 'dayOfWeek phải là số nguyên từ 1 (Thứ 2) đến 7 (Chủ nhật)' });
      }
      if (
        typeof startMinute !== 'number' ||
        typeof endMinute !== 'number' ||
        startMinute < 0 ||
        endMinute > 1440 ||
        startMinute >= endMinute
      ) {
        return res.status(400).json({
          error: 'Khung giờ không hợp lệ: startMinute phải nhỏ hơn endMinute và nằm trong khoảng 0 đến 1440',
        });
      }
    }

    // Lấy slots cũ để lưu vào audit log
    const oldSlots = await prisma.weeklyAvailability.findMany({
      where: { userId: targetUserId, organizationId: authUser.organizationId },
    });

    // Thực thi thay thế trong Transaction
    const result = await prisma.$transaction(async (tx) => {
      await tx.weeklyAvailability.deleteMany({
        where: {
          userId: targetUserId,
          organizationId: authUser.organizationId,
        },
      });

      if (slots.length > 0) {
        await tx.weeklyAvailability.createMany({
          data: slots.map((s: { dayOfWeek: number; startMinute: number; endMinute: number }) => ({
            userId: targetUserId,
            organizationId: authUser.organizationId,
            dayOfWeek: s.dayOfWeek,
            startMinute: s.startMinute,
            endMinute: s.endMinute,
          })),
        });
      }

      return tx.weeklyAvailability.findMany({
        where: { userId: targetUserId, organizationId: authUser.organizationId },
        orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
      });
    });

    // Ghi audit log
    logAuditEvent({
      req,
      action: 'SCHEDULE_AVAILABILITY_UPDATE',
      resourceType: 'WeeklyAvailability',
      resourceId: targetUserId,
      metadata: {
        userId: targetUserId,
        previousCount: oldSlots.length,
        newCount: slots.length,
      },
    });

    return res.json({
      message: 'Cập nhật giờ sẵn sàng làm việc thành công',
      slots: result,
    });
  } catch (error) {
    console.error('[schedule] Error updating availability:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * GET /api/v1/admin/schedule/shifts
 * Lấy danh sách ca làm việc theo khoảng thời gian, kèm cờ phát hiện xung đột
 */
export const getWorkShifts = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { from, to, userId } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: 'Tham số khoảng thời gian (from, to) là bắt buộc' });
    }

    const fromDate = new Date(from as string);
    const toDate = new Date(to as string);

    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return res.status(400).json({ error: 'Định dạng ngày tháng không hợp lệ (ISO format)' });
    }

    if (fromDate >= toDate) {
      return res.status(400).json({ error: 'Thời gian bắt đầu (from) phải trước thời gian kết thúc (to)' });
    }

    const where: any = {
      organizationId: authUser.organizationId,
      startTime: { lte: toDate },
      endTime: { gte: fromDate },
    };

    if (userId) {
      where.userId = userId as string;
    }

    const shifts = await prisma.workShift.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            employeeCode: true,
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    // SERVER PHÁT HIỆN XUNG ĐỘT (Conflict Detection)
    // Nhóm ca theo nhân viên và so sánh giao thoa thời gian
    const userShiftMap = new Map<string, typeof shifts>();
    for (const shift of shifts) {
      if (shift.status === 'CANCELLED') continue;
      const list = userShiftMap.get(shift.userId) || [];
      list.push(shift);
      userShiftMap.set(shift.userId, list);
    }

    const conflictMap = new Map<string, string[]>();

    for (const [, userShifts] of userShiftMap.entries()) {
      for (let i = 0; i < userShifts.length; i++) {
        for (let j = i + 1; j < userShifts.length; j++) {
          const a = userShifts[i];
          const b = userShifts[j];

          // Khoảng giao thoa: a.startTime < b.endTime && a.endTime > b.startTime
          if (a.startTime < b.endTime && a.endTime > b.startTime) {
            const listA = conflictMap.get(a.id) || [];
            listA.push(b.id);
            conflictMap.set(a.id, listA);

            const listB = conflictMap.get(b.id) || [];
            listB.push(a.id);
            conflictMap.set(b.id, listB);
          }
        }
      }
    }

    const responseData = shifts.map((shift) => {
      const conflicts = conflictMap.get(shift.id) || [];
      return {
        ...shift,
        hasConflict: conflicts.length > 0,
        conflictShiftIds: conflicts,
      };
    });

    return res.json({
      data: responseData,
      total: responseData.length,
      conflictCount: Array.from(conflictMap.keys()).length,
    });
  } catch (error) {
    console.error('[schedule] Error fetching work shifts:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * PUT /api/v1/admin/schedule/shifts/:id/reschedule
 * Dời ca làm việc: Server tự kiểm tra xung đột và kiểm tra giờ rảnh của nhân sự
 */
export const rescheduleWorkShift = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { newStartTime, newEndTime, reason } = req.body;

    if (!newStartTime || !newEndTime) {
      return res.status(400).json({ error: 'Thời gian mới (newStartTime, newEndTime) là bắt buộc' });
    }

    const newStart = new Date(newStartTime);
    const newEnd = new Date(newEndTime);

    if (isNaN(newStart.getTime()) || isNaN(newEnd.getTime())) {
      return res.status(400).json({ error: 'Định dạng thời gian không hợp lệ' });
    }

    if (newStart >= newEnd) {
      return res.status(400).json({ error: 'Giờ bắt đầu mới phải trước giờ kết thúc mới' });
    }

    // Validate: ca không được kéo dài quá 24 giờ
    const durationMs = newEnd.getTime() - newStart.getTime();
    if (durationMs > 24 * 60 * 60 * 1000) {
      return res.status(400).json({ error: 'Thời lượng ca làm việc không được vượt quá 24 giờ' });
    }

    // Tìm ca trong tổ chức của caller (chặn chéo tổ chức)
    const shift = await prisma.workShift.findFirst({
      where: {
        id,
        organizationId: authUser.organizationId,
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    if (!shift) {
      return res.status(404).json({ error: 'Không tìm thấy ca làm việc trong tổ chức của bạn' });
    }

    // 1. SERVER KIỂM TRA XUNG ĐỘT (Conflict Check với các ca khác của cùng nhân sự)
    const overlappingShifts = await prisma.workShift.findMany({
      where: {
        organizationId: authUser.organizationId,
        userId: shift.userId,
        id: { not: id },
        status: { not: 'CANCELLED' },
        startTime: { lt: newEnd },
        endTime: { gt: newStart },
      },
    });

    if (overlappingShifts.length > 0) {
      return res.status(409).json({
        error: 'Khung giờ mới bị xung đột với ca làm việc khác của nhân sự này',
        conflicts: overlappingShifts.map((s) => ({
          id: s.id,
          title: s.title,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      });
    }

    // 2. SERVER KIỂM TRA GIỜ RẢNH (Availability Check)
    const { dayOfWeek: startDayOfWeek, minuteOfDay: startMinute } = getVietnamDayOfWeekAndMinute(newStart);
    const { dayOfWeek: endDayOfWeek, minuteOfDay: endMinute } = getVietnamDayOfWeekAndMinute(newEnd);
    const isAcrossMidnight = startDayOfWeek !== endDayOfWeek;

    const allUserAvailabilities = await prisma.weeklyAvailability.findMany({
      where: {
        organizationId: authUser.organizationId,
        userId: shift.userId,
      },
    });

    let availabilityChecked = false;
    let availabilityWarning: string | null = null;

    if (allUserAvailabilities.length === 0) {
      // Nhân viên chưa đăng ký giờ rảnh: giữ cho phép dời ca, đánh dấu cờ availabilityChecked = false
      availabilityChecked = false;
      availabilityWarning = 'Nhân viên chưa đăng ký giờ rảnh, hệ thống không kiểm tra được';
    } else {
      availabilityChecked = true;
      const startDayAvails = allUserAvailabilities.filter((a) => a.dayOfWeek === startDayOfWeek);

      if (!isAcrossMidnight) {
        // Ca nằm trọn vẹn trong một ngày
        const isWithin = startDayAvails.some(
          (slot) => startMinute >= slot.startMinute && endMinute <= slot.endMinute
        );

        if (!isWithin) {
          return res.status(422).json({
            error: 'Ca mới nằm ngoài khung giờ sẵn sàng làm việc (Availability) của nhân sự',
            registeredSlots: startDayAvails.map((a) => ({
              startMinute: a.startMinute,
              endMinute: a.endMinute,
              startFormatted: `${Math.floor(a.startMinute / 60)}:${String(a.startMinute % 60).padStart(2, '0')}`,
              endFormatted: `${Math.floor(a.endMinute / 60)}:${String(a.endMinute % 60).padStart(2, '0')}`,
            })),
          });
        }
      } else {
        // Ca qua nửa đêm: ngày 1 phải cover từ startMinute -> 1440, ngày 2 phải cover từ 0 -> endMinute
        const endDayAvails = allUserAvailabilities.filter((a) => a.dayOfWeek === endDayOfWeek);
        const day1Covered = startDayAvails.some(
          (slot) => startMinute >= slot.startMinute && slot.endMinute >= 1440
        );
        const day2Covered =
          endMinute === 0 ||
          endDayAvails.some((slot) => slot.startMinute <= 0 && endMinute <= slot.endMinute);

        if (!day1Covered || !day2Covered) {
          return res.status(422).json({
            error: 'Ca mới qua nửa đêm nằm ngoài khung giờ sẵn sàng làm việc của nhân sự',
          });
        }
      }
    }

    // 3. CẬP NHẬT DATABASE
    const updatedShift = await prisma.workShift.update({
      where: { id },
      data: {
        startTime: newStart,
        endTime: newEnd,
        notes: reason ? `${shift.notes || ''} [Dời ca: ${reason}]`.trim() : shift.notes,
      },
    });

    // 4. GHI AUDIT LOG
    logAuditEvent({
      req,
      action: 'SHIFT_RESCHEDULE',
      resourceType: 'WorkShift',
      resourceId: id,
      metadata: {
        shiftId: id,
        userId: shift.userId,
        oldStartTime: shift.startTime,
        oldEndTime: shift.endTime,
        newStartTime: newStart,
        newEndTime: newEnd,
        reason: reason || 'Điều phối viên dời ca trên hệ thống',
        availabilityChecked,
        warning: availabilityWarning || undefined,
      },
    });

    return res.json({
      message: 'Dời ca làm việc thành công',
      shift: updatedShift,
      availabilityChecked,
      warning: availabilityWarning || undefined,
    });
  } catch (error) {
    console.error('[schedule] Error rescheduling shift:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
