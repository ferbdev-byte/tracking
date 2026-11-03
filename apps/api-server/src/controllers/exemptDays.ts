import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { getTodayDateStringGMT7 } from '../utils/timezone';
import { isExemptScheduledDayOff, getExemptStandardWorkDays, automaticExemptSeed, EXEMPT_DAYS_OFF_PER_MONTH } from '../utils/workMetrics';

/**
 * Validate YYYY-MM-DD format and check if date is real
 */
function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Checks if a given YYYY-MM-DD belongs to current month or previous month in GMT+7
 */
function isCurrentOrPreviousMonth(dateStr: string): boolean {
  const todayStr = getTodayDateStringGMT7();
  const [curYear, curMonth] = todayStr.split('-').map(Number);
  const [tYear, tMonth] = dateStr.split('-').map(Number);

  // Current month
  if (tYear === curYear && tMonth === curMonth) return true;

  // Previous month
  let prevYear = curYear;
  let prevMonth = curMonth - 1;
  if (prevMonth === 0) {
    prevMonth = 12;
    prevYear -= 1;
  }
  return tYear === prevYear && tMonth === prevMonth;
}

/**
 * GET /api/v1/exempt-days/my?month=YYYY-MM
 * User EXEMPT tự xem danh sách ngày nghỉ của chính mình trong tháng
 */
export const getMyExemptDays = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { id: true, username: true, role: true, fullName: true, attendanceMode: true, attendanceExemptNote: true }
    });

    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy người dùng' });
    }

    if (user.attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'Tính năng ngày nghỉ linh hoạt chỉ áp dụng cho nhân viên chế độ EXEMPT' });
    }

    const todayStr = getTodayDateStringGMT7();
    const queryMonth = (req.query.month as string) || todayStr.substring(0, 7); // 'YYYY-MM'

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(queryMonth)) {
      return res.status(400).json({ error: 'Định dạng tháng không hợp lệ (YYYY-MM)' });
    }

    const daysOff = await prisma.exemptDayOff.findMany({
      where: {
        userId: user.id,
        organizationId: authUser.organizationId,
        date: { startsWith: queryMonth }
      },
      include: {
        creator: {
          select: { id: true, username: true, fullName: true }
        }
      },
      orderBy: { date: 'asc' }
    });

    const declaredDates = daysOff.map(d => d.date);

    // Compute fallback Sundays if declared count < EXEMPT_DAYS_OFF_PER_MONTH
    const [year, month] = queryMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const fallbackDates: string[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const check = isExemptScheduledDayOff(dStr, declaredDates, automaticExemptSeed(user));
      if (check.isDefaultFallback) {
        fallbackDates.push(dStr);
      }
    }

    res.json({
      month: queryMonth,
      maxAllowed: EXEMPT_DAYS_OFF_PER_MONTH,
      usedCount: daysOff.length,
      remainingCount: Math.max(0, EXEMPT_DAYS_OFF_PER_MONTH - daysOff.length),
      standardWorkDays: getExemptStandardWorkDays(queryMonth),
      declaredDays: daysOff.map(d => ({
        id: d.id,
        date: d.date,
        note: d.note,
        createdAt: d.createdAt,
        createdBy: d.creator ? { id: d.creator.id, fullName: d.creator.fullName || d.creator.username } : null
      })),
      fallbackDays: fallbackDates
    });
  } catch (error) {
    console.error('[exemptDays] getMyExemptDays error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};

/**
 * POST /api/v1/exempt-days/my
 * User EXEMPT tự đặt ngày nghỉ (tối đa EXEMPT_DAYS_OFF_PER_MONTH ngày/tháng)
 */
export const createMyExemptDay = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { date, note } = req.body;

    if (!date || !isValidDateString(date)) {
      return res.status(400).json({ error: 'Ngày không hợp lệ (định dạng YYYY-MM-DD)' });
    }

    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { id: true, username: true, attendanceMode: true }
    });

    if (!user || user.attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'Chỉ nhân viên chế độ EXEMPT mới có thể đặt ngày nghỉ linh hoạt' });
    }

    if (!isCurrentOrPreviousMonth(date)) {
      return res.status(400).json({ error: 'Chỉ được chọn ngày nghỉ trong tháng hiện tại hoặc tháng trước' });
    }

    const targetMonth = date.substring(0, 7);

    // Check count in that month
    const existingInMonth = await prisma.exemptDayOff.findMany({
      where: {
        userId: user.id,
        organizationId: authUser.organizationId,
        date: { startsWith: targetMonth }
      }
    });

    const alreadyChosen = existingInMonth.some(d => d.date === date);
    if (!alreadyChosen && existingInMonth.length >= EXEMPT_DAYS_OFF_PER_MONTH) {
      return res.status(400).json({
        error: `Đã đạt hạn mức tối đa ${EXEMPT_DAYS_OFF_PER_MONTH} ngày nghỉ trong tháng ${targetMonth}. Vui lòng xóa ngày đã chọn nếu muốn đổi.`
      });
    }

    const record = await prisma.exemptDayOff.upsert({
      where: {
        userId_date: {
          userId: user.id,
          date
        }
      },
      update: {
        note: note ? String(note).trim() : null,
        createdById: authUser.id
      },
      create: {
        userId: user.id,
        organizationId: authUser.organizationId,
        date,
        note: note ? String(note).trim() : null,
        createdById: authUser.id
      }
    });

    logAuditEvent({
      req,
      action: 'EXEMPT_DAY_OFF_CREATE',
      resourceType: 'ExemptDayOff',
      resourceId: record.id,
      metadata: {
        actor: { id: authUser.id, username: authUser.username || '' },
        ip: req.ip,
        targetUserId: user.id,
        date,
        note: note || null
      }
    });

    res.status(201).json({
      message: 'Đặt ngày nghỉ thành công',
      data: record
    });
  } catch (error) {
    console.error('[exemptDays] createMyExemptDay error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};

/**
 * DELETE /api/v1/exempt-days/my/:date
 * User EXEMPT tự xóa ngày nghỉ của chính mình
 */
export const deleteMyExemptDay = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { date } = req.params;

    if (!date || !isValidDateString(date)) {
      return res.status(400).json({ error: 'Ngày không hợp lệ (định dạng YYYY-MM-DD)' });
    }

    if (!isCurrentOrPreviousMonth(date)) {
      return res.status(400).json({ error: 'Chỉ được xóa ngày nghỉ trong tháng hiện tại hoặc tháng trước' });
    }

    const existing = await prisma.exemptDayOff.findUnique({
      where: {
        userId_date: {
          userId: authUser.id,
          date
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Không tìm thấy ngày nghỉ này để xóa' });
    }

    await prisma.exemptDayOff.delete({
      where: { id: existing.id }
    });

    logAuditEvent({
      req,
      action: 'EXEMPT_DAY_OFF_DELETE',
      resourceType: 'ExemptDayOff',
      resourceId: existing.id,
      metadata: {
        actor: { id: authUser.id, username: authUser.username || '' },
        ip: req.ip,
        targetUserId: authUser.id,
        date,
        previousNote: existing.note
      }
    });

    res.json({ message: 'Xóa ngày nghỉ thành công' });
  } catch (error) {
    console.error('[exemptDays] deleteMyExemptDay error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};

/**
 * GET /api/v1/admin/users/:userId/exempt-days?month=YYYY-MM
 * Admin xem danh sách ngày nghỉ của nhân viên EXEMPT
 */
export const getAdminUserExemptDays = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { userId } = req.params;
    const queryMonth = (req.query.month as string) || getTodayDateStringGMT7().substring(0, 7);

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(queryMonth)) {
      return res.status(400).json({ error: 'Định dạng tháng không hợp lệ (YYYY-MM)' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId, organizationId: authUser.organizationId },
      select: { id: true, username: true, role: true, fullName: true, attendanceMode: true, attendanceExemptNote: true }
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
    }

    const daysOff = await prisma.exemptDayOff.findMany({
      where: {
        userId,
        organizationId: authUser.organizationId,
        date: { startsWith: queryMonth }
      },
      include: {
        creator: {
          select: { id: true, username: true, fullName: true }
        }
      },
      orderBy: { date: 'asc' }
    });

    const declaredDates = daysOff.map(d => d.date);

    // Compute fallback Sundays if declared count < EXEMPT_DAYS_OFF_PER_MONTH
    const [year, month] = queryMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const fallbackDates: string[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const check = isExemptScheduledDayOff(dStr, declaredDates, automaticExemptSeed(targetUser));
      if (check.isDefaultFallback) {
        fallbackDates.push(dStr);
      }
    }

    res.json({
      user: {
        id: targetUser.id,
        username: targetUser.username,
        fullName: targetUser.fullName,
        attendanceMode: targetUser.attendanceMode,
        attendanceExemptNote: targetUser.attendanceExemptNote
      },
      month: queryMonth,
      maxAllowed: EXEMPT_DAYS_OFF_PER_MONTH,
      usedCount: daysOff.length,
      remainingCount: Math.max(0, EXEMPT_DAYS_OFF_PER_MONTH - daysOff.length),
      standardWorkDays: getExemptStandardWorkDays(queryMonth),
      declaredDays: daysOff.map(d => ({
        id: d.id,
        date: d.date,
        note: d.note,
        createdAt: d.createdAt,
        createdBy: d.creator ? { id: d.creator.id, fullName: d.creator.fullName || d.creator.username } : null
      })),
      fallbackDays: fallbackDates
    });
  } catch (error) {
    console.error('[exemptDays] getAdminUserExemptDays error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};

/**
 * POST /api/v1/admin/users/:userId/exempt-days
 * Admin đặt ngày nghỉ cho nhân viên EXEMPT
 */
export const createAdminUserExemptDay = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { userId } = req.params;
    const { date, note } = req.body;

    if (!date || !isValidDateString(date)) {
      return res.status(400).json({ error: 'Ngày không hợp lệ (định dạng YYYY-MM-DD)' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId, organizationId: authUser.organizationId },
      select: { id: true, username: true, attendanceMode: true }
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
    }

    if (targetUser.attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'Chỉ có thể đặt ngày nghỉ linh hoạt cho nhân viên có chế độ EXEMPT' });
    }

    const targetMonth = date.substring(0, 7);

    // Check count in that month
    const existingInMonth = await prisma.exemptDayOff.findMany({
      where: {
        userId,
        organizationId: authUser.organizationId,
        date: { startsWith: targetMonth }
      }
    });

    const alreadyChosen = existingInMonth.some(d => d.date === date);
    if (!alreadyChosen && existingInMonth.length >= EXEMPT_DAYS_OFF_PER_MONTH) {
      return res.status(400).json({
        error: `Nhân viên đã đạt hạn mức tối đa ${EXEMPT_DAYS_OFF_PER_MONTH} ngày nghỉ trong tháng ${targetMonth}. Vui lòng xóa ngày đã chọn trước.`
      });
    }

    const record = await prisma.exemptDayOff.upsert({
      where: {
        userId_date: {
          userId,
          date
        }
      },
      update: {
        note: note ? String(note).trim() : null,
        createdById: authUser.id
      },
      create: {
        userId,
        organizationId: authUser.organizationId,
        date,
        note: note ? String(note).trim() : null,
        createdById: authUser.id
      }
    });

    logAuditEvent({
      req,
      action: 'EXEMPT_DAY_OFF_ADMIN_CREATE',
      resourceType: 'ExemptDayOff',
      resourceId: record.id,
      metadata: {
        actor: { id: authUser.id, username: authUser.username || '' },
        ip: req.ip,
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        date,
        note: note || null
      }
    });

    res.status(201).json({
      message: 'Đặt ngày nghỉ cho nhân viên thành công',
      data: record
    });
  } catch (error) {
    console.error('[exemptDays] createAdminUserExemptDay error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};

/**
 * DELETE /api/v1/admin/users/:userId/exempt-days/:date
 * Admin xóa ngày nghỉ của nhân viên EXEMPT
 */
export const deleteAdminUserExemptDay = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { userId, date } = req.params;

    if (!date || !isValidDateString(date)) {
      return res.status(400).json({ error: 'Ngày không hợp lệ (định dạng YYYY-MM-DD)' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId, organizationId: authUser.organizationId },
      select: { id: true, username: true }
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
    }

    const existing = await prisma.exemptDayOff.findUnique({
      where: {
        userId_date: {
          userId,
          date
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Không tìm thấy ngày nghỉ này để xóa' });
    }

    await prisma.exemptDayOff.delete({
      where: { id: existing.id }
    });

    logAuditEvent({
      req,
      action: 'EXEMPT_DAY_OFF_ADMIN_DELETE',
      resourceType: 'ExemptDayOff',
      resourceId: existing.id,
      metadata: {
        actor: { id: authUser.id, username: authUser.username || '' },
        ip: req.ip,
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        date,
        previousNote: existing.note
      }
    });

    res.json({ message: 'Xóa ngày nghỉ thành công' });
  } catch (error) {
    console.error('[exemptDays] deleteAdminUserExemptDay error:', error);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
};
