import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { getDayBoundsGMT7, getTodayDateStringGMT7 } from '../utils/timezone';
import { io } from '../index';
import { calculateEmployeeStatus, calculateDetailedTrackingStatus } from '@tracking/shared-types';
import * as bcrypt from 'bcryptjs';
import { AuthorizedRequest } from '../middleware/authorization';
import { uploadAvatarToStorage } from '../utils/storage';
import { cleanOldDataSchema } from '../utils/validation';
import { AuthorizationService } from '../services/AuthorizationService';
import { sendPushNotification } from '../services/notification';
const prisma = new PrismaClient();
const authService = new AuthorizationService();

import { LRUCache } from 'lru-cache';
const dashboardCache = new LRUCache<string, any>({
  max: 100,
  ttl: 5000, // 5 seconds cache
});

export const getDashboard = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const cacheKey = `dashboard_${authUser.id}_${authUser.organizationId}`;
    if (dashboardCache.has(cacheKey)) {
      return res.json(dashboardCache.get(cacheKey));
    }

    const today = getTodayDateStringGMT7();
    const { start, end } = getDayBoundsGMT7(today);

    const [userScope, attendanceScope, checkinScope, locationScope] = await Promise.all([
      authService.resolveScope(authUser, 'reports.view', 'User'),
      authService.resolveScope(authUser, 'reports.view', 'Attendance'),
      authService.resolveScope(authUser, 'reports.view', 'Checkin'),
      authService.resolveScope(authUser, 'reports.view', 'Location')
    ]);

    const users = await prisma.user.findMany({
      where: { AND: [{ role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } }, userScope] },
      select: { id: true }
    });
    const totalEmployees = users.length;
    const userIds = users.map(u => u.id);

    if (totalEmployees === 0) {
      return res.json({
        totalEmployees: 0,
        working: 0,
        idle: 0,
        offline: 0,
        checkedIn: 0,
        notCheckedIn: 0,
        activeShifts: 0,
        liveCount: 0,
        recentCount: 0,
        staleCount: 0,
        offlineTrackingCount: 0,
        notTrackingCount: 0,
        notStartedCount: 0,
        checkinsToday: 0,
        recentActivities: []
      });
    }

    const [
      attendancesToday,
      checkinsToday,
      recentCheckins,
      recentAttendances,
      locations
    ] = await Promise.all([
      prisma.attendance.findMany({
        where: {
          AND: [
            { startTime: { gte: start, lte: end } },
            { userId: { in: userIds } },
            attendanceScope
          ]
        },
        select: { id: true, userId: true, startTime: true, endTime: true, lastHeartbeatAt: true },
        orderBy: { startTime: 'desc' }
      }),
      prisma.checkin.count({
        where: {
          AND: [
            { deviceTime: { gte: start, lte: end } },
            { userId: { in: userIds } },
            checkinScope
          ]
        }
      }),
      prisma.checkin.findMany({
        where: {
          AND: [
            { deviceTime: { gte: start, lte: end } },
            { userId: { in: userIds } },
            checkinScope
          ]
        },
        orderBy: { deviceTime: 'desc' },
        take: 20,
        select: {
          id: true,
          userId: true,
          deviceTime: true,
          latitude: true,
          longitude: true,
          imageUrl: true,
          user: { select: { username: true, fullName: true } }
        }
      }),
      prisma.attendance.findMany({
        where: {
          AND: [
            { startTime: { gte: start, lte: end } },
            { userId: { in: userIds } },
            attendanceScope
          ]
        },
        orderBy: { startTime: 'desc' },
        take: 20,
        select: {
          id: true,
          userId: true,
          startTime: true,
          endTime: true,
          user: { select: { username: true, fullName: true } }
        }
      }),
      prisma.location.groupBy({
        by: ['userId'],
        _max: { deviceTime: true, serverTime: true },
        where: {
          AND: [
            locationScope,
            { userId: { in: userIds } }
          ]
        }
      })
    ]);

    const activities = [
      ...recentCheckins.map(c => ({
        id: c.id,
        userId: c.userId,
        userName: c.user.fullName || c.user.username,
        type: 'CHECK_IN',
        timestamp: c.deviceTime,
        latitude: c.latitude,
        longitude: c.longitude,
        hasPhoto: !!c.imageUrl
      })),
      ...recentAttendances.map(a => ({
        id: a.id + '_start',
        userId: a.userId,
        userName: a.user.fullName || a.user.username,
        type: 'START_SHIFT',
        timestamp: a.startTime
      })),
      ...recentAttendances.filter(a => a.endTime).map(a => ({
        id: a.id + '_end',
        userId: a.userId,
        userName: a.user.fullName || a.user.username,
        type: 'END_SHIFT',
        timestamp: a.endTime!
      }))
    ].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 20);

    const locMap = new Map(locations.map(l => [
      l.userId,
      { deviceTime: l._max.deviceTime, serverTime: l._max.serverTime }
    ]));

    // Pre-index active attendances for O(1) lookup
    const activeAttendanceMap = new Map<string, typeof attendancesToday[0]>();
    for (const att of attendancesToday) {
      if (!att.endTime && !activeAttendanceMap.has(att.userId)) {
        activeAttendanceMap.set(att.userId, att);
      }
    }

    let working = 0;
    let idle = 0;
    let offline = 0;
    let liveCount = 0;
    let recentCount = 0;
    let staleCount = 0;
    let offlineTrackingCount = 0;
    let notTrackingCount = 0;
    let notStartedCount = 0;
    let checkedIn = 0;

    const now = Date.now();

    users.forEach(u => {
      const uAttendance = activeAttendanceMap.get(u.id);
      if (uAttendance) checkedIn++;
      const latestGps = locMap.get(u.id);
      const latestGpsTimeMs = latestGps?.deviceTime ? latestGps.deviceTime.getTime() : null;
      const latestServerReceiptTimeMs = latestGps?.serverTime ? latestGps.serverTime.getTime() : null;

      const status = calculateEmployeeStatus(
        now,
        latestGpsTimeMs,
        uAttendance ? uAttendance.startTime.getTime() : null,
        uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null,
        latestServerReceiptTimeMs
      );

      const detailed = calculateDetailedTrackingStatus(
        now,
        latestGpsTimeMs,
        uAttendance ? uAttendance.startTime.getTime() : null,
        uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null,
        uAttendance && uAttendance.lastHeartbeatAt ? uAttendance.lastHeartbeatAt.getTime() : null,
        latestServerReceiptTimeMs
      );

      if (status.status === 'WORKING') working++;
      else if (status.status === 'IDLE') idle++;
      else offline++;

      if (detailed.trackingStatus === 'LIVE') liveCount++;
      else if (detailed.trackingStatus === 'RECENT') recentCount++;
      else if (detailed.trackingStatus === 'STALE') staleCount++;
      else if (detailed.trackingStatus === 'OFFLINE') offlineTrackingCount++;
      else if (detailed.trackingStatus === 'NOT_TRACKING') notTrackingCount++;
      else notStartedCount++;
    });

    const responseData = {
      totalEmployees,
      working,
      idle,
      offline,
      checkedIn,
      notCheckedIn: Math.max(0, totalEmployees - checkedIn),
      activeShifts: checkedIn,
      liveCount,
      recentCount,
      staleCount,
      offlineTrackingCount,
      notTrackingCount,
      notStartedCount,
      checkinsToday,
      recentActivities: activities
    };

    dashboardCache.set(cacheKey, responseData);
    res.json(responseData);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getEmployees = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const today = getTodayDateStringGMT7();
    const { start, end } = getDayBoundsGMT7(today);

    const [userScope, attendanceScope, checkinScope, locationScope] = await Promise.all([
      authService.resolveScope(authUser, 'users.view', 'User'),
      authService.resolveScope(authUser, 'users.view', 'Attendance'),
      authService.resolveScope(authUser, 'users.view', 'Checkin'),
      authService.resolveScope(authUser, 'users.view', 'Location')
    ]);

    const employees = await prisma.user.findMany({
      where: { AND: [{ role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } }, userScope] },
      select: {
        id: true,
        username: true,
        fullName: true,
        employeeCode: true,
        phone: true,
        email: true,
        position: true,
        department: true,
        departmentId: true,
        teamId: true,
        avatarUrl: true,
        role: true,
        rbacRole: { select: { id: true, name: true } },
        orgDepartment: { select: { id: true, name: true } },
        team: { select: { id: true, name: true } }
      }
    });

    const empIds = employees.map(emp => emp.id);
    if (empIds.length === 0) {
      return res.json([]);
    }

    const [attendances, latestLocations, checkinsToday] = await Promise.all([
      prisma.attendance.findMany({
        where: {
          AND: [
            { OR: [{ startTime: { gte: start, lte: end } }, { endTime: null }] },
            { userId: { in: empIds } },
            attendanceScope
          ]
        },
        select: {
          id: true,
          userId: true,
          startTime: true,
          endTime: true,
          startLatitude: true,
          startLongitude: true,
          startAccuracy: true,
          endLatitude: true,
          endLongitude: true,
          endAccuracy: true,
          lastHeartbeatAt: true
        },
        orderBy: { startTime: 'desc' }
      }),
      prisma.location.findMany({
        where: {
          AND: [
            locationScope,
            { userId: { in: empIds } }
          ]
        },
        select: {
          userId: true,
          latitude: true,
          longitude: true,
          accuracy: true,
          speed: true,
          heading: true,
          deviceTime: true,
          serverTime: true
        },
        distinct: ['userId'],
        orderBy: { deviceTime: 'desc' }
      }),
      prisma.checkin.findMany({
        where: {
          AND: [
            { deviceTime: { gte: start, lte: end } },
            { userId: { in: empIds } },
            checkinScope
          ]
        },
        select: { id: true, userId: true, deviceTime: true },
        orderBy: { deviceTime: 'desc' }
      })
    ]);

    // Build O(1) lookup maps
    const activeAttendanceMap = new Map<string, typeof attendances[0]>();
    const latestAttendanceMap = new Map<string, typeof attendances[0]>();
    for (const att of attendances) {
      if (!latestAttendanceMap.has(att.userId)) {
        latestAttendanceMap.set(att.userId, att);
      }
      if (!att.endTime && !activeAttendanceMap.has(att.userId)) {
        activeAttendanceMap.set(att.userId, att);
      }
    }

    const latestLocMap = new Map<string, typeof latestLocations[0]>();
    for (const loc of latestLocations) {
      if (!latestLocMap.has(loc.userId)) {
        latestLocMap.set(loc.userId, loc);
      }
    }

    const checkinCountMap = new Map<string, number>();
    const lastCheckinTimeMap = new Map<string, Date>();
    for (const chk of checkinsToday) {
      checkinCountMap.set(chk.userId, (checkinCountMap.get(chk.userId) || 0) + 1);
      if (!lastCheckinTimeMap.has(chk.userId)) {
        lastCheckinTimeMap.set(chk.userId, chk.deviceTime);
      }
    }

    const now = Date.now();
    const result = employees.map(emp => {
      const activeAttendance = activeAttendanceMap.get(emp.id) || latestAttendanceMap.get(emp.id);
      const latestLoc = latestLocMap.get(emp.id);
      const latestGpsTimeMs = latestLoc ? latestLoc.deviceTime.getTime() : null;
      const latestServerReceiptTimeMs = latestLoc ? latestLoc.serverTime.getTime() : null;
      const checkinCount = checkinCountMap.get(emp.id) || 0;
      const lastCheckinTime = lastCheckinTimeMap.get(emp.id) || null;

      const statusResult = calculateEmployeeStatus(
        now,
        latestGpsTimeMs,
        activeAttendance ? activeAttendance.startTime.getTime() : null,
        activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null,
        latestServerReceiptTimeMs
      );

      const detailedTracking = calculateDetailedTrackingStatus(
        now,
        latestGpsTimeMs,
        activeAttendance ? activeAttendance.startTime.getTime() : null,
        activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null,
        activeAttendance?.lastHeartbeatAt ? activeAttendance.lastHeartbeatAt.getTime() : null,
        latestServerReceiptTimeMs
      );

      return {
        id: emp.id,
        name: emp.fullName || emp.username,
        username: emp.username,
        fullName: emp.fullName,
        employeeCode: emp.employeeCode,
        phone: emp.phone,
        email: emp.email,
        position: emp.position,
        department: emp.orgDepartment?.name || emp.department || 'Chưa phân ban',
        departmentId: emp.departmentId,
        team: emp.team?.name || null,
        teamId: emp.teamId,
        role: emp.role,
        roleName: emp.rbacRole?.name || emp.role,
        avatarUrl: emp.avatarUrl,
        status: statusResult.status,
        statusReason: statusResult.reason,
        trackingStatus: detailedTracking.trackingStatus,
        trackingStatusLabel: detailedTracking.statusLabel,
        isLocationStale: detailedTracking.isStale,
        secondsSinceLastGps: detailedTracking.secondsSinceLastGps,
        shift: {
          status: activeAttendance ? (activeAttendance.endTime ? 'ENDED' : 'WORKING') : 'NOT_STARTED',
          startTime: activeAttendance?.startTime || null,
          endTime: activeAttendance?.endTime || null,
          attendanceStartTimeMs: activeAttendance ? activeAttendance.startTime.getTime() : null,
          attendanceEndTimeMs: activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null,
          lastHeartbeatAt: activeAttendance?.lastHeartbeatAt || null,
        },
        checkinLocation: activeAttendance ? {
          latitude: activeAttendance.startLatitude,
          longitude: activeAttendance.startLongitude,
          accuracy: activeAttendance.startAccuracy,
          timestamp: activeAttendance.startTime
        } : null,
        checkoutLocation: (activeAttendance && activeAttendance.endTime && activeAttendance.endLatitude && activeAttendance.endLongitude) ? {
          latitude: activeAttendance.endLatitude,
          longitude: activeAttendance.endLongitude,
          accuracy: activeAttendance.endAccuracy,
          timestamp: activeAttendance.endTime
        } : null,
        lastKnownLocation: latestLoc ? {
          latitude: latestLoc.latitude,
          longitude: latestLoc.longitude,
          accuracy: latestLoc.accuracy,
          speed: latestLoc.speed,
          heading: latestLoc.heading,
          timestamp: latestLoc.deviceTime,
          isStale: detailedTracking.isStale
        } : null,
        lastLocation: latestLoc ? {
          latitude: latestLoc.latitude,
          longitude: latestLoc.longitude,
          accuracy: latestLoc.accuracy
        } : null,
        lastSeen: latestLoc ? latestLoc.deviceTime : null,
        attendanceStartTimeMs: activeAttendance ? activeAttendance.startTime.getTime() : null,
        attendanceEndTimeMs: activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null,
        checkinCountToday: checkinCount,
        lastCheckinTime: lastCheckinTime
      };
    });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getEmployeeHistory = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { date } = req.query; // YYYY-MM-DD

    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }

    const canView = await authService.canAccessResource(authUser, 'tracking.history', 'User', id);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { start, end } = getDayBoundsGMT7(date);

    const locations = await prisma.location.findMany({
      where: {
        userId: id,
        deviceTime: { gte: start, lte: end }
      },
      orderBy: { deviceTime: 'asc' }
    });

    const checkins = await prisma.checkin.findMany({
      where: {
        userId: id,
        deviceTime: { gte: start, lte: end }
      },
      orderBy: { deviceTime: 'asc' }
    });

    const attendances = await prisma.attendance.findMany({
      where: {
        userId: id,
        startTime: { gte: start, lte: end }
      },
      orderBy: { startTime: 'asc' }
    });

    res.json({ locations, checkins, attendances });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getEmployeeLocationsPaginated = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { date, cursor, limit = '100' } = req.query; // date: YYYY-MM-DD

    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }

    const canView = await authService.canAccessResource(authUser, 'tracking.history', 'User', id);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { start, end } = getDayBoundsGMT7(date);
    if (isNaN(start.getTime())) {
      return res.status(400).json({ error: 'Invalid date value' });
    }
    const takeAmount = Math.max(1, Math.min(parseInt(limit as string) || 100, 500));

    const whereClause = {
      userId: id,
      deviceTime: { gte: start, lte: end }
    };

    // Only count total on the first page load
    const totalCount = cursor ? undefined : await prisma.location.count({ where: whereClause });

    const locations = await prisma.location.findMany({
      where: whereClause,
      take: takeAmount + 1, // Take one extra to check if there is a next page
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor as string } : undefined,
      orderBy: [{ deviceTime: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        speed: true,
        deviceTime: true,
        serverTime: true
      }
    });

    let nextCursor = null;
    if (locations.length > takeAmount) {
      locations.pop(); // Remove the extra item
      nextCursor = locations[locations.length - 1].id;
    }

    res.json({
      data: locations,
      pagination: {
        total: totalCount,
        nextCursor
      }
    });
  } catch (error) {
    console.error('getEmployeeLocationsPaginated Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getDailyReconciliation = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { date } = req.query; // YYYY-MM-DD

    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }

    const { start, end } = getDayBoundsGMT7(date);

    const userScope = await authService.resolveScope(authUser, 'reports.view', 'User');
    const attendanceScope = await authService.resolveScope(authUser, 'reports.view', 'Attendance');
    const checkinScope = await authService.resolveScope(authUser, 'reports.view', 'Checkin');

    const users = await prisma.user.findMany({
      where: { AND: [{ role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } }, userScope] },
      select: { id: true, username: true }
    });

    const userIds = users.map(u => u.id);
    if (userIds.length === 0) {
      return res.json([]);
    }

    const attendances = await prisma.attendance.findMany({
      where: {
        AND: [
          { startTime: { gte: start, lte: end } },
          { userId: { in: userIds } },
          attendanceScope
        ]
      },
      select: { userId: true, startTime: true, endTime: true },
      orderBy: { startTime: 'asc' }
    });

    const checkins = await prisma.checkin.findMany({
      where: {
        AND: [
          { deviceTime: { gte: start, lte: end } },
          { userId: { in: userIds } },
          checkinScope
        ]
      },
      select: { userId: true, deviceTime: true },
      orderBy: { deviceTime: 'asc' }
    });

    const attendancesByUser = new Map<string, { shiftStart: Date | null; shiftEnd: Date | null }>();
    for (const a of attendances) {
      const existing = attendancesByUser.get(a.userId);
      if (!existing) {
        attendancesByUser.set(a.userId, { shiftStart: a.startTime, shiftEnd: a.endTime });
      } else {
        // since ordered by startTime asc, keep earlier shiftStart, update shiftEnd
        existing.shiftEnd = a.endTime;
      }
    }

    const checkinsByUser = new Map<string, { count: number; first: Date | null; last: Date | null }>();
    for (const c of checkins) {
      const existing = checkinsByUser.get(c.userId);
      if (!existing) {
        checkinsByUser.set(c.userId, { count: 1, first: c.deviceTime, last: c.deviceTime });
      } else {
        existing.count++;
        existing.last = c.deviceTime;
      }
    }

    const report = users.map(user => {
      const att = attendancesByUser.get(user.id);
      const chk = checkinsByUser.get(user.id);

      return {
        id: user.id,
        username: user.username,
        shiftStart: att?.shiftStart || null,
        shiftEnd: att?.shiftEnd || null,
        checkinCount: chk?.count || 0,
        firstCheckin: chk?.first || null,
        lastCheckin: chk?.last || null,
      };
    });

    res.json(report);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getRoles = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    // System roles don't have organizationId
    const roles = await prisma.role.findMany({
      where: {
        OR: [
          { organizationId: authUser.organizationId },
          { organizationId: null }
        ]
      },
      include: {
        permissions: { include: { permission: true } }
      }
    });
    res.json(roles);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getAccounts = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const userScope = await authService.resolveScope(authUser, 'users.manage', 'User');

    const accounts = await prisma.user.findMany({
      where: userScope,
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
        fullName: true,
        employeeCode: true,
        phone: true,
        email: true,
        position: true,
        department: true,
        departmentId: true,
        teamId: true,
        avatarUrl: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(accounts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createAccount = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { username, password, fullName, employeeCode, phone, email, position, department, departmentId, teamId } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
      });
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department' });
      }
    }

    if (teamId) {
      const team = await prisma.team.findUnique({
        where: { id_organizationId: { id: teamId, organizationId: authUser.organizationId } }
      });
      if (!team) {
        return res.status(400).json({ error: 'Invalid team' });
      }
      if (departmentId && team.departmentId !== departmentId) {
        return res.status(400).json({ error: 'Team does not belong to the specified department' });
      }
      if (!departmentId) {
        return res.status(400).json({ error: 'departmentId is required when teamId is specified' });
      }
    }

    // Default to EMPLOYEE role ID
    const employeeRole = await prisma.role.findFirst({ where: { name: 'EMPLOYEE', isSystem: true } });
    if (!employeeRole) {
      return res.status(500).json({ error: 'System roles not found' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        username,
        password: hashedPassword,
        role: 'USER', // Legacy compatibility
        roleId: employeeRole.id,
        organizationId: authUser.organizationId,
        fullName,
        employeeCode,
        phone,
        email,
        position,
        department,
        departmentId: departmentId || null,
        teamId: teamId || null,
        createdById: authUser.id
      },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, createdById: true }
    });

    res.status(201).json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteAccount = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    if (authUser.id === id) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền xóa' });
      }
    }

    await prisma.user.delete({ where: { id } });
    io.emit('force_logout', { userId: id });
    res.json({ message: 'User deleted successfully' });
  } catch (error: any) {
    console.error(error);
    if (error.code === 'P2003') {
      return res.status(409).json({
        error: 'Không thể xóa tài khoản này vì đã có dữ liệu hoạt động lịch sử (Tọa độ GPS, Chấm công...). Vui lòng Vô hiệu hóa tài khoản để bảo toàn toàn vẹn dữ liệu.'
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateAccountStatus = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive must be a boolean' });
    }

    if (authUser.id === id && !isActive) {
      return res.status(400).json({ error: 'Cannot disable your own account' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền thay đổi trạng thái' });
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true }
    });

    if (!isActive) {
      io.emit('force_logout', { userId: id });
    }

    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const resetPassword = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'New password is required' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền đổi mật khẩu' });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const cleanOldData = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    // RBAC is now enforced via requirePermission('users.manage') on the route


    const validationResult = cleanOldDataSchema.safeParse(req.query);
    if (!validationResult.success) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors
      });
    }

    const { days } = validationResult.data;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const result = await prisma.location.deleteMany({
      where: {
        AND: [
          { deviceTime: { lt: cutoffDate } },
          { organizationId: authUser.organizationId }
        ]
      }
    });

    res.json({
      message: `Deleted ${result.count} location records older than ${days} days.`,
      deletedCount: result.count
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateProfile = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { fullName, employeeCode, phone, email, position, department, departmentId, teamId, role, roleId } = req.body;

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id, organizationId: authUser.organizationId } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
      });
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department' });
      }
    }

    if (teamId) {
      const team = await prisma.team.findUnique({
        where: { id_organizationId: { id: teamId, organizationId: authUser.organizationId } }
      });
      if (!team) {
        return res.status(400).json({ error: 'Invalid team' });
      }
      // Use the provided departmentId if present, otherwise use existing
      const currentDeptId = departmentId !== undefined ? departmentId : existing.departmentId;
      if (currentDeptId && team.departmentId !== currentDeptId) {
        return res.status(400).json({ error: 'Team does not belong to the specified department' });
      }
      if (!currentDeptId) {
        return res.status(400).json({ error: 'departmentId is required when teamId is specified' });
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        fullName,
        employeeCode,
        phone,
        email,
        position,
        department,
        ...(departmentId !== undefined && { departmentId: departmentId || null }),
        ...(teamId !== undefined && { teamId: teamId || null }),
        ...(role !== undefined && { role }),
        ...(roleId !== undefined && { roleId: roleId || null })
      },
      select: { id: true, username: true, role: true, roleId: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true }
    });

    if (roleId !== undefined && roleId !== existing.roleId) {
      sendPushNotification(
        id, 
        'Thay đổi chức vụ', 
        `Chức vụ của bạn đã được quản trị viên cập nhật. Vui lòng đăng nhập lại để cập nhật quyền.`
      );
    } else if (departmentId !== undefined && departmentId !== existing.departmentId) {
      sendPushNotification(
        id, 
        'Thay đổi phòng ban', 
        `Bạn đã được chuyển sang phòng ban mới.`
      );
    }

    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const uploadAvatarController = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const avatarUrl = await uploadAvatarToStorage(file.path, file.filename, file.mimetype);

    await prisma.user.update({
      where: { id },
      data: { avatarUrl }
    });

    res.json({ avatarUrl });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};
