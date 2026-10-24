import { Request, Response } from 'express';
import { prisma } from '../db';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { attendanceSchema } from '../utils/validation';
import { isLateStart } from '../utils/trackingPolicy';
import { closeExpiredShift } from '../utils/shiftExpiry';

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
      include: { user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true, departmentId: true, teamId: true } } },
    });

    if (!openShift) {
      return res.status(200).json({ success: true, data: null });
    }

    // Nếu ca đã vượt mốc 17:30 (giờ VN) của ngày bắt đầu, tự động đóng ca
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
      include: { user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true, departmentId: true, teamId: true } } },
    });
    if (existingOpenShift) {
      const closeResult = await closeExpiredShift(existingOpenShift, new Date());
      if (!closeResult.closed && existingOpenShift.endTime === null) {
        const isLate = existingOpenShift.user?.attendanceMode === 'EXEMPT' ? false : isLateStart(existingOpenShift.startTime);
        return res.status(200).json({ success: true, data: { ...existingOpenShift, isLate }, message: 'Shift already active' });
      }
      // Nếu ca cũ đã hết hạn và vừa được đóng lúc 17:30, cho phép tiếp tục tạo ca mới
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
      },
      include: { user: { select: { fullName: true, username: true, attendanceMode: true, attendanceExemptNote: true } } }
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
    });

    if (!openAttendance) {
      return res.status(400).json({ error: 'No active shift found for this time' });
    }

    const attendance = await prisma.attendance.update({
      where: { id: openAttendance.id },
      data: {
        endEventId: eventId || undefined,
        endTime: new Date(deviceTime || Date.now()),
        endLatitude: latitude,
        endLongitude: longitude,
        endAccuracy: accuracy || null,
      },
      include: { user: { select: { fullName: true, username: true } } }
    });

    socketService.emitToAuthorizedScope(
      'new_activity', 
      {
        id: attendance.id + '_end',
        userId: attendance.userId,
        userName: attendance.user.fullName || attendance.user.username,
        type: 'END_SHIFT',
        timestamp: attendance.endTime
      },
      authUser.organizationId,
      attendance.userId,
      authUser.departmentId,
      authUser.teamId
    );

    res.status(200).json({ success: true, data: attendance });
  } catch (error) {
    console.error('Error ending shift:', error);
    res.status(500).json({ error: 'Failed to end shift' });
  }
};
