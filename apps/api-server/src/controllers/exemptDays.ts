import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { getTodayDateStringGMT7 } from '../utils/timezone';
import { isExemptScheduledDayOff, getExemptStandardWorkDays, automaticExemptSeed, isExemptSundayOnlyMonth } from '../utils/workMetrics';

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

    // Days off of the month: first 4 Sundays from EXEMPT_SUNDAY_ONLY_FROM, else legacy declared + Sunday top-up
    const sundayOnly = isExemptSundayOnlyMonth(queryMonth);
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
      maxAllowed: 0,
      selectionDisabled: true,
      rule: sundayOnly ? 'FIRST_4_SUNDAYS' : 'LEGACY_DECLARED',
      usedCount: sundayOnly ? 0 : daysOff.length,
      remainingCount: 0,
      standardWorkDays: getExemptStandardWorkDays(queryMonth),
      declaredDays: (sundayOnly ? [] : daysOff).map(d => ({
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
 * Nhân viên tự đặt ngày nghỉ.
 * Closed since 2026-11 (owner rule 2026-11-03): EXEMPT staff rest on the first 4 Sundays of the month and nobody picks days off.
 */
export const createMyExemptDay = (_req: AuthorizedRequest, res: Response) => exemptSelectionClosed(res);

/**
 * Nhân viên xóa ngày nghỉ đã chọn.
 * Closed since 2026-11 (owner rule 2026-11-03): EXEMPT staff rest on the first 4 Sundays of the month and nobody picks days off.
 */
export const deleteMyExemptDay = (_req: AuthorizedRequest, res: Response) => exemptSelectionClosed(res);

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

    // Days off of the month: first 4 Sundays from EXEMPT_SUNDAY_ONLY_FROM, else legacy declared + Sunday top-up
    const sundayOnly = isExemptSundayOnlyMonth(queryMonth);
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
      maxAllowed: 0,
      selectionDisabled: true,
      rule: sundayOnly ? 'FIRST_4_SUNDAYS' : 'LEGACY_DECLARED',
      usedCount: sundayOnly ? 0 : daysOff.length,
      remainingCount: 0,
      standardWorkDays: getExemptStandardWorkDays(queryMonth),
      declaredDays: (sundayOnly ? [] : daysOff).map(d => ({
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
 * Admin đặt ngày nghỉ linh hoạt cho nhân viên.
 * Closed since 2026-11 (owner rule 2026-11-03): EXEMPT staff rest on the first 4 Sundays of the month and nobody picks days off.
 */
export const createAdminUserExemptDay = (_req: AuthorizedRequest, res: Response) => exemptSelectionClosed(res);

/**
 * Admin xóa ngày nghỉ linh hoạt của nhân viên.
 * Closed since 2026-11 (owner rule 2026-11-03): EXEMPT staff rest on the first 4 Sundays of the month and nobody picks days off.
 */
export const deleteAdminUserExemptDay = (_req: AuthorizedRequest, res: Response) => exemptSelectionClosed(res);


function exemptSelectionClosed(res: Response) {
  return res.status(403).json({
    error: "Từ tháng 11/2026, nhân viên chấm công linh hoạt nghỉ cố định 4 Chủ nhật đầu tháng; không còn chọn hoặc xóa ngày nghỉ.",
    code: "EXEMPT_SELECTION_CLOSED",
  });
}
