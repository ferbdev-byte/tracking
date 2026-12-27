import { Request, Response } from 'express';
import { rejectGpsPoint, withGpsWrite } from '../services/DeveloperGpsPrivacy';
import { prisma } from '../db';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { attendanceSchema, breakStartSchema, breakEndSchema } from '../utils/validation';
import { isLateStart, canStartAttendance } from '../utils/trackingPolicy';
import { pauseForLunch, privacyDay, LUNCH_PRIVACY_REASON, canTrackShiftAt, planOf, hoursPolicy, ShiftWindow, PLAN_START_EARLY_MIN, PLAN_START_LATE_MIN } from '../utils/shiftPrivacy';
import { closeExpiredShift, closeShiftInTransaction, isWithinOvertimeWindow } from '../utils/shiftExpiry';
import { recordStartSite } from '../services/siteCheck';
import { matchWifi, recordWifiStart, roleCode, WIFI_SOURCE } from '../services/companyWifi';
import { resolveForUsers, toClock } from '../services/shiftPlans';
import { DEFAULT_SHIFT } from '../utils/workMetrics';

/**
 * B116: the plan assigned to this person (own, team, department or the company default), or null when nobody assigned one.
 * A read failure falls back to null: the fixed day 07:30-08:15 / 17:30, exactly as before.
 */
async function assignedPlan(user: { id: string; organizationId: string; teamId?: string | null; departmentId?: string | null }): Promise<ShiftWindow | null> {
  try {
    const rule = (await resolveForUsers(prisma, user.organizationId, [{ id: user.id, teamId: user.teamId, departmentId: user.departmentId }])).get(user.id);
    if (!rule || rule === DEFAULT_SHIFT) return null;
    return planOf({ startMinute: rule.startMinute, endMinute: rule.endMinute, breakStartMinute: rule.breakStartMinute, breakEndMinute: rule.breakEndMinute, lateGraceMinutes: rule.lateGraceMinutes });
  } catch (error: any) {
    console.error('[shift-plan] read failed, fixed day applies:', error?.message || error);
    return null;
  }
}

/** What the app shows and checks before Vào ca: the person's plan and its start window, in HH:MM. null = fixed day. */
export function planView(plan: ShiftWindow | null) {
  if (!plan) return null;
  const clock = (m: number) => toClock(Math.min(1440, Math.max(0, m)))!;
  return { ...plan, start: clock(plan.startMinute), end: clock(plan.endMinute), startFrom: clock(plan.startMinute - PLAN_START_EARLY_MIN), startUntil: clock(plan.startMinute + PLAN_START_LATE_MIN), autoEnd: clock(plan.endMinute + 30) };
}

export const getMyShiftPlan = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
  res.status(200).json({ success: true, data: planView(await assignedPlan(authUser)) });
};

export const getCurrentShift = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const sixteenHoursAgo = new Date(Date.now() - 16 * 60 * 60 * 1000);
    const openShift = await prisma.attendance.findFirst({
      where: { userId: authUser.id, endTime: null, startTime: { gte: sixteenHoursAgo } },
      orderBy: { startTime: 'desc' },
      include: {
        user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true, departmentId: true, teamId: true } },
        breaks: { orderBy: { startTime: 'asc' } },
      },
    });

    if (!openShift) {
      return res.status(200).json({ success: true, data: null });
    }

    // Nếu ca đã vượt mốc hết hạn tự động (17:30 ca thường hoặc 22:00 tăng ca), tự động đóng ca
    const closeResult = await closeExpiredShift(openShift, new Date());
    if (closeResult.closed || openShift.endTime !== null) {
      return res.status(200).json({ success: true, data: null });
    }

    await pauseForLunch(openShift);
    const isLate = openShift.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(openShift.startTime, undefined, planOf(openShift.shiftPlan));
    return res.status(200).json({ success: true, data: { ...openShift, isLate } });
  } catch (error) {
    console.error('Error getting current shift:', error);
    res.status(500).json({ error: 'Failed to get current shift' });
  }
};

export const startShift = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validationResult = attendanceSchema.safeParse(req.body);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors
      });
    }

    const { eventId, userId, latitude, longitude, accuracy, deviceTime, wifi: wifiInput } = validationResult.data;


    if (userId !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden: userId mismatch' });
    }

    // Deduplication check
    if (eventId) {
      const existing = await prisma.attendance.findUnique({
        where: { startEventId: eventId },
        include: { breaks: { orderBy: { startTime: 'asc' } } },
      });
      if (existing) {
        return res.status(200).json({ success: true, data: existing, message: 'Already processed' });
      }
    }

    // Check for existing open shift (within last 16 hours) — return it instead of creating a duplicate
    const sixteenHoursAgo = new Date(Date.now() - 16 * 60 * 60 * 1000);
    const existingOpenShift = await prisma.attendance.findFirst({
      where: { userId, endTime: null, startTime: { gte: sixteenHoursAgo } },
      orderBy: { startTime: 'desc' },
      include: {
        user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true, departmentId: true, teamId: true } },
        breaks: { orderBy: { startTime: 'asc' } },
      },
    });
    if (existingOpenShift) {
      const closeResult = await closeExpiredShift(existingOpenShift, new Date());
      if (!closeResult.closed && existingOpenShift.endTime === null) {
        const isLate = existingOpenShift.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(existingOpenShift.startTime, undefined, planOf(existingOpenShift.shiftPlan));
        return res.status(200).json({ success: true, data: { ...existingOpenShift, isLate }, message: 'Shift already active' });
      }
      // Nếu ca cũ đã hết hạn và vừa được đóng, cho phép tiếp tục tạo ca mới
    }

    // B116: a person with an assigned shift starts from 45 min before to 45 min after its start; everyone else 07:30-08:15.
    const plan = await assignedPlan(authUser);
    if (!canStartAttendance(deviceTime || Date.now(), authUser.role, plan) || !canStartAttendance(Date.now(), authUser.role, plan)) {
      const view = planView(plan);
      const error = view
        ? `Ca của bạn bắt đầu lúc ${view.start}. Chỉ bấm Vào ca được từ ${view.startFrom} đến ${view.startUntil} (giờ Việt Nam). Ngoài giờ này thì báo quản lý.`
        : 'Chỉ được bắt đầu ca từ 07:30 đến 08:15 (giờ Việt Nam). Ngoài giờ này thì báo quản lý.';
      return res.status(422).json({ error, code: 'ATTENDANCE_START_WINDOW', ...(view ? { plan: view } : {}) });
    }
    const startAt = new Date(deviceTime || Date.now());
    const asShift = [{ startTime: startAt, shiftPlan: plan }];
    const outsidePrivacy = hoursPolicy(startAt, asShift) !== 'ALLOWED' || await rejectGpsPoint(authUser.organizationId, userId, startAt.getTime());
    const attendance = await withGpsWrite(authUser.organizationId, [userId], async (tx, blocked) => {
      const hideStart = outsidePrivacy || blocked(userId, new Date(deviceTime || Date.now()));
      return tx.attendance.create({
      data: {
        startEventId: eventId || undefined,
        userId,
        organizationId: authUser.organizationId,
        startTime: new Date(deviceTime || Date.now()),
        startLatitude: hideStart ? 0 : latitude,
        startLongitude: hideStart ? 0 : longitude,
        startAccuracy: hideStart ? null : accuracy || null,
        status: 'ACTIVE',
        ...(plan ? { shiftPlan: plan } : {}),
      },
      include: {
        user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true } },
        breaks: true,
      }
      });
    });

    socketService.emitToAuthorizedScope(
      'new_activity',
      {
        id: attendance.id + '_start',
        userId: attendance.userId,
        userName: attendance.user.fullName || attendance.user.username,
        type: 'START_SHIFT',
        timestamp: attendance.startTime
      },
      authUser.organizationId,
      attendance.userId,
      authUser.departmentId,
      authUser.teamId
    );

    // Emit the check-in location so the map updates immediately
    if (!outsidePrivacy && hoursPolicy(Date.now(), asShift) === 'ALLOWED') socketService.emitToAuthorizedScope(
      'user_location_update',
      {
        userId: attendance.userId,
        latitude: attendance.startLatitude,
        longitude: attendance.startLongitude,
        accuracy: attendance.startAccuracy,
        deviceTime: attendance.startTime,
        eventId: attendance.startEventId,
        serverReceivedAt: new Date().toISOString(),
      },
      authUser.organizationId,
      attendance.userId,
      authUser.departmentId,
      authUser.teamId
    );

    // B116 GĐ2: inside/outside the person's work site. Runs after the shift exists and never blocks it; a failure only skips the flag.
    // B254: a start on the company Wi-Fi counts as inside the site and is logged for the admin. Never blocks the shift.
    const wifi = await matchWifi(prisma, { organizationId: authUser.organizationId, role: roleCode(req), bssid: wifiInput?.bssid })
      .catch((error: any) => { console.error('[company-wifi] skipped:', error?.message || error); return null; });
    if (wifi) await recordWifiStart(prisma, { organizationId: authUser.organizationId, userId, attendanceId: attendance.id, wifi })
      .catch((error: any) => console.error('[company-wifi] log skipped:', error?.message || error));
    const siteRow = await recordStartSite(prisma, {
      organizationId: authUser.organizationId,
      userId,
      attendanceId: attendance.id,
      latitude: attendance.startLatitude,
      longitude: attendance.startLongitude,
      viaWifi: !!wifi,
    }).catch((error: any) => { console.error('[site-check] skipped:', error?.message || error); return null; });
    const site = wifi ? { ...(siteRow ?? {}), source: WIFI_SOURCE, wifiName: wifi.name } : siteRow;

    const isLate = attendance.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(attendance.startTime, undefined, plan);
    res.status(201).json({ success: true, data: { ...attendance, isLate, ...(site ? { site } : {}) } });
  } catch (error) {
    console.error('Error starting shift:', error);
    res.status(500).json({ error: 'Failed to start shift' });
  }
};

export const endShift = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validationResult = attendanceSchema.safeParse(req.body);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors
      });
    }

    const { eventId, userId, latitude, longitude, accuracy, deviceTime } = validationResult.data;

    if (userId !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden: userId mismatch' });
    }

    // Deduplication check
    if (eventId) {
      const existing = await prisma.attendance.findUnique({
        where: { endEventId: eventId },
        include: { breaks: { orderBy: { startTime: 'asc' } } },
      });
      if (existing) {
        return res.status(200).json({ success: true, data: existing, message: 'Already processed' });
      }
    }

    // Find the latest open attendance for the user that started before this end event
    const openAttendance = await prisma.attendance.findFirst({
      where: {
        userId,
        endTime: null,
        startTime: { lte: new Date(deviceTime || Date.now()) }
      },
      orderBy: {
        startTime: 'desc',
      },
      include: {
        user: { select: { fullName: true, username: true } },
        breaks: true,
      }
    });

    if (!openAttendance) {
      return res.status(400).json({ error: 'No active shift found for this time' });
    }

    const endAt = new Date(deviceTime || Date.now());
    const captureEndLocation = canTrackShiftAt(openAttendance, endAt) && !await rejectGpsPoint(authUser.organizationId, userId, endAt.getTime());

    // Đóng ca và toàn bộ các break còn mở qua transaction thống nhất
    await closeShiftInTransaction({
      attendanceId: openAttendance.id,
      endTime: endAt,
      endEventId: eventId || undefined,
      endLatitude: captureEndLocation ? latitude : null,
      endLongitude: captureEndLocation ? longitude : null,
      endAccuracy: captureEndLocation ? accuracy || null : null,
      plan: planOf(openAttendance.shiftPlan),
    });

    const updatedAttendance = await prisma.attendance.findUnique({
      where: { id: openAttendance.id },
      include: {
        user: { select: { fullName: true, username: true } },
        breaks: { orderBy: { startTime: 'asc' } },
      }
    });

    if (updatedAttendance) {
      socketService.emitToAuthorizedScope(
        'new_activity',
        {
          id: updatedAttendance.id + '_end',
          userId: updatedAttendance.userId,
          userName: updatedAttendance.user.fullName || updatedAttendance.user.username,
          type: 'END_SHIFT',
          timestamp: updatedAttendance.endTime
        },
        authUser.organizationId,
        updatedAttendance.userId,
        authUser.departmentId,
        authUser.teamId
      );
    }

    res.status(200).json({ success: true, data: updatedAttendance });
  } catch (error) {
    console.error('Error ending shift:', error);
    res.status(500).json({ error: 'Failed to end shift' });
  }
};

/**
 * POST /api/v1/attendance/break/start
 * Bắt đầu khoảng tạm rời ca (ON_BREAK).
 * - Yêu cầu ca đang mở và ở trạng thái ACTIVE hoặc OVERTIME.
 * - Giờ tính bằng giờ server (UTC+7).
 */
export const startBreak = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validationResult = breakStartSchema.safeParse(req.body);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors,
      });
    }

    const { reason } = validationResult.data;

    // Tìm ca mở hiện tại
    const shift = await prisma.attendance.findFirst({
      where: { userId: authUser.id, endTime: null },
      orderBy: { startTime: 'desc' },
      include: {
        breaks: { where: { endTime: null } },
      },
    });

    if (!shift) {
      return res.status(400).json({ error: 'No active shift found' });
    }

    // Kiểm tra hết hạn ca
    const closeResult = await closeExpiredShift(shift, new Date());
    if (closeResult.closed || shift.endTime !== null) {
      return res.status(400).json({ error: 'Shift has already expired and ended' });
    }

    // Kiểm tra trạng thái hiện tại
    if (shift.status !== 'ACTIVE' && shift.status !== 'OVERTIME') {
      return res.status(400).json({ error: `Cannot start break while shift status is ${shift.status}` });
    }

    // Kiểm tra có break nào chưa đóng không
    if (shift.breaks.length > 0) {
      return res.status(400).json({ error: 'A break is already active' });
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const newBreak = await tx.attendanceBreak.create({
        data: {
          attendanceId: shift.id,
          startTime: now,
          reason: reason || null,
        },
      });

      const updatedShift = await tx.attendance.update({
        where: { id: shift.id },
        data: { status: 'ON_BREAK' },
        include: {
          breaks: { orderBy: { startTime: 'asc' } },
        },
      });

      return { newBreak, updatedShift };
    });

    socketService.emitToAuthorizedScope(
      'new_activity',
      {
        id: result.newBreak.id + '_break_start',
        userId: authUser.id,
        userName: authUser.username || 'Employee',
        type: 'START_BREAK',
        timestamp: now,
      },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId
    );

    return res.status(200).json({
      success: true,
      data: {
        shiftId: shift.id,
        break: result.newBreak,
        status: 'ON_BREAK',
        shift: result.updatedShift,
      },
    });
  } catch (error) {
    console.error('Error starting break:', error);
    res.status(500).json({ error: 'Failed to start break' });
  }
};

/**
 * POST /api/v1/attendance/break/end
 * Kết thúc tạm rời ca, quay lại ACTIVE (hoặc OVERTIME nếu ca đang trong tăng ca).
 * - Giờ tính bằng giờ server (UTC+7).
 */
export const endBreak = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validationResult = breakEndSchema.safeParse(req.body);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors,
      });
    }

    const resumeAt = new Date(validationResult.data.deviceTime || Date.now());
    const privacyWindowError = { error: 'Giờ tiếp tục làm việc không hợp lệ.', code: 'PRIVACY_WINDOW' };
    if (resumeAt.getTime() > Date.now() + 30000) return res.status(422).json(privacyWindowError);
    // Offline confirmation belongs to the same day's shift and never reopens an ended shift.
    const shift = await prisma.attendance.findFirst({
      where: { userId: authUser.id, organizationId: authUser.organizationId, startTime: { gte: new Date(privacyDay(resumeAt).start - 27000000), lte: resumeAt }, OR: [{ endTime: null }, { endTime: { gte: resumeAt } }] },
      orderBy: { startTime: 'desc' },
      include: {
        breaks: { orderBy: { startTime: 'desc' } },
      },
    });
    // B116: an assigned shift resumes inside its own hours; without a plan the fixed day applies as before.
    const resumePolicy = hoursPolicy(resumeAt, shift ? [shift] : []);
    // AFTER_WORK chỉ hợp lệ khi ca đang tăng ca (kiểm tra sau khi tìm ca).
    if (resumePolicy !== 'ALLOWED' && resumePolicy !== 'AFTER_WORK') return res.status(422).json(privacyWindowError);

    if (!shift) {
      return res.status(400).json({ error: 'No active shift found' });
    }
    // Same VN day as resumeAt (the query above), so these are that day's bounds for the shift's plan or the fixed day.
    const resumeBounds = privacyDay(shift.startTime, planOf(shift.shiftPlan));
    if (resumePolicy === 'AFTER_WORK' && !(shift.overtimeStart && resumeAt.getTime() < resumeBounds.overtimeEnd)) return res.status(422).json(privacyWindowError);

    // Kiểm tra hết hạn: ON_BREAK qua 17:30 (22:00 nếu tăng ca) thì đóng cả break và ca tại mốc đó
    await closeExpiredShift(shift, new Date());
    if (shift.endTime !== null && !validationResult.data.deviceTime) {
      return res.status(400).json({ error: 'Shift has already expired and ended at 17:30' });
    }

    await pauseForLunch(shift, resumeAt);
    const alreadyConfirmed = shift.breaks.find(b => b.reason?.startsWith(`${LUNCH_PRIVACY_REASON}|`));
    if (alreadyConfirmed && validationResult.data.deviceTime && !shift.breaks.some(b => !b.endTime)) return res.status(200).json({ success: true, data: { status: shift.status, shift } });
    if (shift.status !== 'ON_BREAK' && !shift.endTime) {
      return res.status(400).json({ error: 'Shift is not currently on break' });
    }

    let activeBreak = shift.breaks.find(b => !b.endTime) || shift.breaks.find(b => b.reason === LUNCH_PRIVACY_REASON);
    if (!activeBreak && shift.endTime && resumeAt.getTime() >= resumeBounds.afternoon && shift.startTime.getTime() < resumeBounds.lunch) {
      activeBreak = await prisma.attendanceBreak.create({ data: { attendanceId: shift.id, startTime: new Date(resumeBounds.lunch), endTime: new Date(resumeBounds.afternoon), reason: LUNCH_PRIVACY_REASON } });
    }
    if (!activeBreak || resumeAt.getTime() < activeBreak.startTime.getTime()) {
      return res.status(400).json({ error: 'No active break found' });
    }

    const now = resumeAt;
    // Quay lại OVERTIME nếu ca có overtimeStart, ngược lại quay lại ACTIVE
    const nextStatus = shift.endTime ? 'ENDED' : shift.overtimeStart ? 'OVERTIME' : 'ACTIVE';

    const result = await prisma.$transaction(async (tx) => {
      const updatedBreak = await tx.attendanceBreak.update({
        where: { id: activeBreak.id },
        data: {
          endTime: activeBreak.reason === LUNCH_PRIVACY_REASON ? new Date(resumeBounds.afternoon) : now,
          ...(activeBreak.reason === LUNCH_PRIVACY_REASON ? { reason: `${LUNCH_PRIVACY_REASON}|${now.toISOString()}` } : {}),
        },
      });

      const updatedShift = await tx.attendance.update({
        where: { id: shift.id },
        data: { status: nextStatus },
        include: {
          breaks: { orderBy: { startTime: 'asc' } },
        },
      });

      return { updatedBreak, updatedShift };
    });

    socketService.emitToAuthorizedScope(
      'new_activity',
      {
        id: result.updatedBreak.id + '_break_end',
        userId: authUser.id,
        userName: authUser.username || 'Employee',
        type: 'END_BREAK',
        timestamp: now,
      },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId
    );

    return res.status(200).json({
      success: true,
      data: {
        shiftId: shift.id,
        break: result.updatedBreak,
        status: nextStatus,
        shift: result.updatedShift,
      },
    });
  } catch (error) {
    console.error('Error ending break:', error);
    res.status(500).json({ error: 'Failed to end break' });
  }
};

/**
 * POST /api/v1/attendance/overtime/start
 * Đăng ký tiếp tục làm việc (Tăng ca - OVERTIME).
 * - Chỉ cho phép kích hoạt trong cửa sổ 17:00:00 đến 17:29:59 (giờ UTC+7 ngày bắt đầu ca).
 * - Sau 17:30:00 ca đã ENDED, không còn được phép đăng ký tăng ca.
 */
export const startOvertime = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const shift = await prisma.attendance.findFirst({
      where: { userId: authUser.id, endTime: null },
      orderBy: { startTime: 'desc' },
      include: {
        breaks: { orderBy: { startTime: 'asc' } },
        user: { select: { fullName: true, username: true } },
      },
    });

    if (!shift) {
      return res.status(400).json({ error: 'No active shift found' });
    }

    // Nếu qua 17:30:00, ca đã bị đóng cưỡng chế
    const closeResult = await closeExpiredShift(shift, new Date());
    if (closeResult.closed || shift.endTime !== null) {
      return res.status(400).json({ error: 'Shift has already ended at 17:30, cannot start overtime' });
    }

    if (shift.status === 'OVERTIME') {
      return res.status(200).json({ success: true, data: shift, message: 'Shift is already in overtime' });
    }

    if (shift.status !== 'ACTIVE') {
      return res.status(400).json({ error: `Cannot start overtime while shift status is ${shift.status}. Please end current break first.` });
    }

    const now = new Date();
    const plan = planOf(shift.shiftPlan);
    if (!isWithinOvertimeWindow(now, shift.startTime, plan)) {
      const view = planView(plan);
      return res.status(400).json({
        error: view ? `Overtime registration is only allowed between ${view.end} and ${view.autoEnd}` : 'Overtime registration is only allowed between 17:00:00 and 17:29:59',
      });
    }

    const updatedShift = await prisma.attendance.update({
      where: { id: shift.id },
      data: {
        status: 'OVERTIME',
        overtimeStart: now,
      },
      include: {
        breaks: { orderBy: { startTime: 'asc' } },
        user: { select: { fullName: true, username: true } },
      },
    });

    socketService.emitToAuthorizedScope(
      'new_activity',
      {
        id: updatedShift.id + '_overtime_start',
        userId: authUser.id,
        userName: updatedShift.user.fullName || updatedShift.user.username,
        type: 'START_OVERTIME',
        timestamp: now,
      },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId
    );

    return res.status(200).json({
      success: true,
      data: updatedShift,
    });
  } catch (error) {
    console.error('Error starting overtime:', error);
    res.status(500).json({ error: 'Failed to start overtime' });
  }
};
