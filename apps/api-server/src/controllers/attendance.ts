import { Request, Response } from 'express';
import { prisma } from '../db';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { attendanceSchema, breakStartSchema, breakEndSchema } from '../utils/validation';
import { isLateStart } from '../utils/trackingPolicy';
import { closeExpiredShift, closeShiftInTransaction, isWithinOvertimeWindow } from '../utils/shiftExpiry';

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

    const isLate = openShift.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(openShift.startTime);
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

    const { eventId, userId, latitude, longitude, accuracy, deviceTime } = validationResult.data;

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
        const isLate = existingOpenShift.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(existingOpenShift.startTime);
        return res.status(200).json({ success: true, data: { ...existingOpenShift, isLate }, message: 'Shift already active' });
      }
      // Nếu ca cũ đã hết hạn và vừa được đóng, cho phép tiếp tục tạo ca mới
    }

    const attendance = await prisma.attendance.create({
      data: {
        startEventId: eventId || undefined,
        userId,
        organizationId: authUser.organizationId,
        startTime: new Date(deviceTime || Date.now()),
        startLatitude: latitude,
        startLongitude: longitude,
        startAccuracy: accuracy || null,
        status: 'ACTIVE',
      },
      include: {
        user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true } },
        breaks: true,
      }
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
    socketService.emitToAuthorizedScope(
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

    const isLate = attendance.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(attendance.startTime);
    res.status(201).json({ success: true, data: { ...attendance, isLate } });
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
      }
    });

    if (!openAttendance) {
      return res.status(400).json({ error: 'No active shift found for this time' });
    }

    const endAt = new Date(deviceTime || Date.now());

    // Đóng ca và toàn bộ các break còn mở qua transaction thống nhất
    await closeShiftInTransaction({
      attendanceId: openAttendance.id,
      endTime: endAt,
      endEventId: eventId || undefined,
      endLatitude: latitude,
      endLongitude: longitude,
      endAccuracy: accuracy || null,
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

    const { reason, latitude, longitude } = validationResult.data;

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
          startLatitude: latitude ?? null,
          startLongitude: longitude ?? null,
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

    const { latitude, longitude } = validationResult.data;

    // Tìm ca mở hiện tại
    const shift = await prisma.attendance.findFirst({
      where: { userId: authUser.id, endTime: null },
      orderBy: { startTime: 'desc' },
      include: {
        breaks: { where: { endTime: null }, orderBy: { startTime: 'desc' }, take: 1 },
      },
    });

    if (!shift) {
      return res.status(400).json({ error: 'No active shift found' });
    }

    // Kiểm tra hết hạn: ON_BREAK qua 17:30 thì đóng cả break và ca lúc 17:30:00
    const closeResult = await closeExpiredShift(shift, new Date());
    if (closeResult.closed || shift.endTime !== null) {
      return res.status(400).json({ error: 'Shift has already expired and ended at 17:30' });
    }

    if (shift.status !== 'ON_BREAK') {
      return res.status(400).json({ error: 'Shift is not currently on break' });
    }

    const activeBreak = shift.breaks[0];
    if (!activeBreak) {
      return res.status(400).json({ error: 'No active break found' });
    }

    const now = new Date();
    // Quay lại OVERTIME nếu ca có overtimeStart, ngược lại quay lại ACTIVE
    const nextStatus = shift.overtimeStart ? 'OVERTIME' : 'ACTIVE';

    const result = await prisma.$transaction(async (tx) => {
      const updatedBreak = await tx.attendanceBreak.update({
        where: { id: activeBreak.id },
        data: {
          endTime: now,
          endLatitude: latitude ?? null,
          endLongitude: longitude ?? null,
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
    if (!isWithinOvertimeWindow(now, shift.startTime)) {
      return res.status(400).json({
        error: 'Overtime registration is only allowed between 17:00:00 and 17:29:59',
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

