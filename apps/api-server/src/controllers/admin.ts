import { Request, Response } from 'express';
import { prisma } from '../db';
import { getDayBoundsGMT7, getTodayDateStringGMT7 } from '../utils/timezone';
import { 
  calculateDayWorkMetrics, 
  isExemptScheduledDayOff, 
  calcExemptOvertime, 
  getVNUTCDayOfWeek,
  getExemptStandardWorkDays 
} from '../utils/workMetrics';
import { io, getIO } from '../services/SocketService';
import { calculateEmployeeStatus, calculateDetailedTrackingStatus } from '@tracking/shared-types';
import * as bcrypt from 'bcryptjs';
import { AuthorizedRequest, invalidateAuthUserCache } from '../middleware/authorization';
import { uploadAvatarToStorage } from '../utils/storage';
import { cleanOldDataSchema } from '../utils/validation';
import { AuthorizationService } from '../services/AuthorizationService';
import { sendPushNotification } from '../services/notification';
import { isPointInPolygon } from '../utils/geo';
import { logAuditEvent } from '../utils/auditLogger';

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

    const reqStart = Date.now();
    let usersMs = 0;
    let attendanceMs = 0;
    let locationMs = 0;
    let checkinMs = 0;

    const today = getTodayDateStringGMT7();
    const { start, end } = getDayBoundsGMT7(today);

    const [userScope, attendanceScope, checkinScope, locationScope] = await Promise.all([
      authService.resolveScope(authUser, 'reports.view', 'User'),
      authService.resolveScope(authUser, 'reports.view', 'Attendance'),
      authService.resolveScope(authUser, 'reports.view', 'Checkin'),
      authService.resolveScope(authUser, 'reports.view', 'Location')
    ]);

    const userWhere = {
      AND: [
        { role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope
      ]
    };

    const [
      users,
      attendancesToday,
      checkinsToday,
      recentCheckins,
      recentAttendances,
      locations
    ] = await Promise.all([
      (async () => {
        const s = Date.now();
        const r = await prisma.user.findMany({
          where: userWhere,
          select: { id: true }
        });
        usersMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.attendance.findMany({
          where: {
            AND: [
              { startTime: { gte: start, lte: end } },
              { user: userWhere },
              attendanceScope
            ]
          },
          select: { id: true, userId: true, startTime: true, endTime: true, lastHeartbeatAt: true },
          orderBy: { startTime: 'desc' }
        });
        attendanceMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.checkin.count({
          where: {
            AND: [
              { deviceTime: { gte: start, lte: end } },
              { user: userWhere },
              checkinScope
            ]
          }
        });
        checkinMs = Date.now() - s;
        return r;
      })(),
      prisma.checkin.findMany({
        where: {
          AND: [
            { deviceTime: { gte: start, lte: end } },
            { user: userWhere },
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
            { user: userWhere },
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
      (async () => {
        const s = Date.now();
        const r = await prisma.location.groupBy({
          by: ['userId'],
          _max: { deviceTime: true, serverTime: true },
          where: {
            AND: [
              locationScope,
              { user: userWhere }
            ]
          }
        });
        locationMs = Date.now() - s;
        return r;
      })()
    ]);

    const totalEmployees = users.length;

    if (totalEmployees === 0) {
      if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
        const totalMs = Date.now() - reqStart;
        console.log(`[perf] dashboard: users=${usersMs}ms attendance=${attendanceMs}ms location=${locationMs}ms checkin=${checkinMs}ms total=${totalMs}ms`);
      }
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

    if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
      const totalMs = Date.now() - reqStart;
      console.log(`[perf] dashboard: users=${usersMs}ms attendance=${attendanceMs}ms location=${locationMs}ms checkin=${checkinMs}ms total=${totalMs}ms`);
    }

    dashboardCache.set(cacheKey, responseData);
    res.json(responseData);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getEmployees = async (req: AuthorizedRequest, res: Response) => {
  const reqStart = Date.now();
  let usersMs = 0;
  let attendanceMs = 0;
  let locationMs = 0;
  let checkinMs = 0;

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

    const userWhere = {
      AND: [
        { role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope
      ]
    };

    const [employees, attendances, latestLocations, checkinsToday] = await Promise.all([
      (async () => {
        const s = Date.now();
        const r = await prisma.user.findMany({
          where: userWhere,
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
            attendanceMode: true,
            attendanceExemptNote: true,
            rbacRole: { select: { id: true, name: true } },
            orgDepartment: { select: { id: true, name: true } },
            team: { select: { id: true, name: true } }
          }
        });
        usersMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.attendance.findMany({
          where: {
            AND: [
              { OR: [{ startTime: { gte: start, lte: end } }, { endTime: null }] },
              { user: userWhere },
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
        });
        attendanceMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.location.findMany({
          where: {
            AND: [
              locationScope,
              { user: userWhere }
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
        });
        locationMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.checkin.findMany({
          where: {
            AND: [
              { deviceTime: { gte: start, lte: end } },
              { user: userWhere },
              checkinScope
            ]
          },
          select: { id: true, userId: true, deviceTime: true },
          orderBy: { deviceTime: 'desc' }
        });
        checkinMs = Date.now() - s;
        return r;
      })()
    ]);

    if (employees.length === 0) {
      if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
        const totalMs = Date.now() - reqStart;
        console.log(`[perf] employees: users=${usersMs}ms attendance=0ms location=0ms checkin=0ms total=${totalMs}ms`);
      }
      return res.json([]);
    }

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
        attendanceMode: emp.attendanceMode,
        attendanceExemptNote: emp.attendanceExemptNote,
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

    if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
      const totalMs = Date.now() - reqStart;
      console.log(`[perf] employees: users=${usersMs}ms attendance=${attendanceMs}ms location=${locationMs}ms checkin=${checkinMs}ms total=${totalMs}ms`);
    }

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

function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // metres
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

type RoutePointTuple = [number, number, number, number | null, number | null]; // [lat, lng, timeMs, speed, accuracy]

export const getEmployeeRoute = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { date } = req.query; // YYYY-MM-DD

    // 1. Phân quyền dùng chung canAccessResource với /history
    const canView = await authService.canAccessResource(authUser, 'tracking.history', 'User', id);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // 2. Validate date định dạng và khoảng thời gian (không quá 90 ngày trước, không ở tương lai)
    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }

    const { start, end } = getDayBoundsGMT7(date);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Invalid date value' });
    }

    const now = new Date();
    const diffMs = now.getTime() - start.getTime();
    const maxAgeMs = 90 * 24 * 60 * 60 * 1000;
    if (start.getTime() > now.getTime() + 24 * 60 * 60 * 1000 || diffMs > maxAgeMs) {
      return res.status(400).json({ error: 'Date must be within the last 90 days and not in the future' });
    }

    // 3. Đúng 1 lượt query Location, dùng index [userId, deviceTime], take tối đa 20000
    const rawLocations = await prisma.location.findMany({
      where: {
        userId: id,
        deviceTime: { gte: start, lte: end }
      },
      select: {
        latitude: true,
        longitude: true,
        deviceTime: true,
        speed: true,
        accuracy: true
      },
      orderBy: { deviceTime: 'asc' },
      take: 20000
    });

    const total = rawLocations.length;
    const truncated = total >= 20000;

    // 4. Lọc điểm trùng tọa độ + thời gian và loại bỏ tốc độ nhảy phi thực tế (>150 km/h)
    const filtered: RoutePointTuple[] = [];

    for (const loc of rawLocations) {
      if (loc.latitude == null || loc.longitude == null || isNaN(loc.latitude) || isNaN(loc.longitude)) {
        continue;
      }

      const lat = Number(loc.latitude);
      const lng = Number(loc.longitude);
      const timeMs = loc.deviceTime.getTime();
      const speed = loc.speed != null ? Number(loc.speed) : null;
      const accuracy = loc.accuracy != null ? Number(loc.accuracy) : null;

      if (filtered.length === 0) {
        filtered.push([lat, lng, timeMs, speed, accuracy]);
        continue;
      }

      const prev = filtered[filtered.length - 1];
      const prevLat = prev[0];
      const prevLng = prev[1];
      const prevTimeMs = prev[2];

      // Loại điểm trùng tọa độ + thời gian
      if (lat === prevLat && lng === prevLng && timeMs === prevTimeMs) {
        continue;
      }

      const timeDeltaSec = (timeMs - prevTimeMs) / 1000;
      const distMeters = calculateHaversineDistance(prevLat, prevLng, lat, lng);

      if (timeDeltaSec <= 0) {
        continue;
      }

      const speedKmh = (distMeters / 1000) / (timeDeltaSec / 3600);
      if (speedKmh > 150) {
        // Tốc độ nhảy phi thực tế (>150 km/h) giữa 2 điểm liên tiếp
        continue;
      }

      filtered.push([lat, lng, timeMs, speed, accuracy]);
    }

    // 5. Nếu >3000 điểm thì lấy mẫu
    let resultPoints = filtered;
    if (resultPoints.length > 3000) {
      const stepSampled: RoutePointTuple[] = [];
      stepSampled.push(resultPoints[0]); // Luôn giữ điểm đầu

      let lastKept = resultPoints[0];
      for (let i = 1; i < resultPoints.length - 1; i++) {
        const curr = resultPoints[i];
        const distMeters = calculateHaversineDistance(lastKept[0], lastKept[1], curr[0], curr[1]);
        const timeDiffSec = (curr[2] - lastKept[2]) / 1000;

        if (distMeters >= 10 || timeDiffSec >= 60) {
          stepSampled.push(curr);
          lastKept = curr;
        }
      }

      stepSampled.push(resultPoints[resultPoints.length - 1]); // Luôn giữ điểm cuối

      // Nếu sau bước 1 vẫn >3000 điểm thì lấy mẫu đều
      if (stepSampled.length > 3000) {
        const uniformSampled: RoutePointTuple[] = [];
        const targetCount = 3000;
        const maxIdx = stepSampled.length - 1;

        for (let i = 0; i < targetCount; i++) {
          const idx = Math.round((i * maxIdx) / (targetCount - 1));
          uniformSampled.push(stepSampled[idx]);
        }
        resultPoints = uniformSampled;
      } else {
        resultPoints = stepSampled;
      }
    }

    // 6. Trả về gọn nhẹ
    return res.json({
      points: resultPoints,
      total,
      returned: resultPoints.length,
      truncated
    });
  } catch (error) {
    console.error('getEmployeeRoute error:', error);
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
        avatarUrl: true,
        attendanceMode: true,
        attendanceExemptNote: true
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
    const { username, password, fullName, employeeCode, phone, email, position, department, departmentId, teamId, attendanceMode, attendanceExemptNote } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (attendanceMode !== undefined && attendanceMode !== 'NORMAL' && attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'attendanceMode chỉ nhận giá trị NORMAL hoặc EXEMPT' });
    }

    if (attendanceMode === 'EXEMPT' || attendanceExemptNote) {
      const canManageExempt = await authService.hasPermission(authUser, 'attendance.exempt.manage');
      if (!canManageExempt) {
        return res.status(403).json({ error: 'Forbidden: Cần quyền attendance.exempt.manage để đặt chế độ miễn chấm công' });
      }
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
        attendanceMode: attendanceMode || 'NORMAL',
        attendanceExemptNote: attendanceExemptNote || null,
        createdById: authUser.id
      },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, attendanceMode: true, attendanceExemptNote: true, createdById: true }
    });

    logAuditEvent({
      req,
      action: 'USER_CREATE',
      resourceType: 'User',
      resourceId: user.id,
      metadata: { username: user.username, role: user.role, employeeCode: user.employeeCode, departmentId: user.departmentId }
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
    invalidateAuthUserCache(id);
    io.emit('force_logout', { userId: id });

    logAuditEvent({
      req,
      action: 'USER_DELETE',
      resourceType: 'User',
      resourceId: id,
      metadata: { username: existing.username, fullName: existing.fullName }
    });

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
    invalidateAuthUserCache(id);

    if (!isActive) {
      io.emit('force_logout', { userId: id });
    }

    logAuditEvent({
      req,
      action: isActive ? 'USER_UNLOCK' : 'USER_LOCK',
      resourceType: 'User',
      resourceId: id,
      metadata: { isActive, username: existing.username }
    });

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

    logAuditEvent({
      req,
      action: 'USER_PASSWORD_RESET',
      resourceType: 'User',
      resourceId: id,
      metadata: { username: existing.username }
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
    const { fullName, employeeCode, phone, email, position, department, departmentId, teamId, role, roleId, attendanceMode, attendanceExemptNote } = req.body;

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id, organizationId: authUser.organizationId } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    // 8. Chặn tự sửa chế độ chấm công
    if (id === authUser.id && (attendanceMode !== undefined || attendanceExemptNote !== undefined)) {
      return res.status(403).json({ error: 'Không được phép tự thay đổi chế độ chấm công của chính mình' });
    }

    // 7. Validate attendanceMode
    if (attendanceMode !== undefined && attendanceMode !== 'NORMAL' && attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'attendanceMode chỉ nhận giá trị NORMAL hoặc EXEMPT' });
    }

    // 9. Permission riêng attendance.exempt.manage
    if (attendanceMode !== undefined || attendanceExemptNote !== undefined) {
      const canManageExempt = await authService.hasPermission(authUser, 'attendance.exempt.manage');
      if (!canManageExempt) {
        return res.status(403).json({ error: 'Forbidden: Cần quyền attendance.exempt.manage để thay đổi chế độ chấm công' });
      }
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
        ...(roleId !== undefined && { roleId: roleId || null }),
        ...(attendanceMode !== undefined && { attendanceMode }),
        ...(attendanceExemptNote !== undefined && { attendanceExemptNote: attendanceExemptNote || null })
      },
      select: { id: true, username: true, role: true, roleId: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, attendanceMode: true, attendanceExemptNote: true }
    });
    invalidateAuthUserCache(id);

    const modeChanged = attendanceMode !== undefined && attendanceMode !== existing.attendanceMode;
    const noteChanged = attendanceExemptNote !== undefined && attendanceExemptNote !== existing.attendanceExemptNote;
    if (modeChanged || noteChanged) {
      logAuditEvent({
        req,
        action: 'USER_ATTENDANCE_MODE_CHANGE',
        resourceType: 'User',
        resourceId: id,
        metadata: {
          actor: { id: authUser.id, username: authUser.username || '' },
          ip: req.ip,
          targetUserId: id,
          targetUsername: existing.username,
          changes: {
            attendanceMode: modeChanged ? { old: existing.attendanceMode, new: attendanceMode } : undefined,
            attendanceExemptNote: noteChanged ? { old: existing.attendanceExemptNote, new: attendanceExemptNote } : undefined
          }
        }
      });
    }

    if (roleId !== undefined && roleId !== existing.roleId) {
      logAuditEvent({
        req,
        action: 'USER_ROLE_CHANGE',
        resourceType: 'User',
        resourceId: id,
        metadata: { oldRoleId: existing.roleId, newRoleId: roleId, username: existing.username }
      });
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

export const getTimesheetRange = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { startDate, endDate, department, userId } = req.query;

    if (!startDate || typeof startDate !== 'string' || !endDate || typeof endDate !== 'string') {
      return res.status(400).json({ error: 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)' });
    }

    const { start: rangeStart } = getDayBoundsGMT7(startDate);
    const { end: rangeEnd } = getDayBoundsGMT7(endDate);

    if (isNaN(rangeStart.getTime()) || isNaN(rangeEnd.getTime())) {
      return res.status(400).json({ error: 'Định dạng ngày không hợp lệ (YYYY-MM-DD)' });
    }

    if (rangeStart.getTime() > rangeEnd.getTime()) {
      return res.status(400).json({ error: 'startDate phải trước hoặc bằng endDate' });
    }

    const diffDays = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays > 31) {
      return res.status(400).json({ error: 'Khoảng thời gian tối đa được chọn là 31 ngày' });
    }

    // RBAC Scopes
    const userScope = await authService.resolveScope(authUser, 'reports.view', 'User');
    const attendanceScope = await authService.resolveScope(authUser, 'reports.view', 'Attendance');
    const checkinScope = await authService.resolveScope(authUser, 'reports.view', 'Checkin');
    const leaveScope = await authService.resolveScope(authUser, 'reports.view', 'LeaveRequest');

    const userWhere: any = {
      AND: [
        { role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope
      ]
    };
    if (department && typeof department === 'string' && department !== 'ALL') {
      userWhere.AND.push({ department });
    }
    if (userId && typeof userId === 'string' && userId !== 'ALL') {
      userWhere.AND.push({ id: userId });
    }

    const users = await prisma.user.findMany({
      where: userWhere,
      select: {
        id: true,
        username: true,
        fullName: true,
        employeeCode: true,
        department: true,
        position: true,
        isActive: true,
        createdAt: true,
        attendanceMode: true,
        attendanceExemptNote: true,
      },
      orderBy: [{ department: 'asc' }, { fullName: 'asc' }, { username: 'asc' }]
    });

    const userIds = users.map(u => u.id);
    if (userIds.length === 0) {
      return res.json({ summary: [], details: [], meta: { startDate, endDate, totalUsers: 0 } });
    }

    // Query Attendances
    const attendances = await prisma.attendance.findMany({
      where: {
        AND: [
          { startTime: { gte: rangeStart, lte: rangeEnd } },
          { userId: { in: userIds } },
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
      },
      orderBy: { startTime: 'asc' }
    });

    // Query Checkins
    const checkins = await prisma.checkin.findMany({
      where: {
        AND: [
          { deviceTime: { gte: rangeStart, lte: rangeEnd } },
          { userId: { in: userIds } },
          checkinScope
        ]
      },
      select: {
        id: true,
        userId: true,
        deviceTime: true,
        latitude: true,
        longitude: true,
      },
      orderBy: { deviceTime: 'asc' }
    });

    // Query Approved Leaves
    const leaves = await prisma.leaveRequest.findMany({
      where: {
        AND: [
          { userId: { in: userIds } },
          { status: 'APPROVED' },
          { startDate: { lte: rangeEnd } },
          { endDate: { gte: rangeStart } },
          leaveScope
        ]
      },
      select: {
        id: true,
        userId: true,
        startDate: true,
        endDate: true,
        type: true,
        reason: true,
      }
    });

    // Query Geofences for matching check-in locations
    const geofences = await prisma.geofence.findMany({
      where: {
        organizationId: authUser.organizationId,
        isActive: true
      },
      select: {
        id: true,
        name: true,
        polygon: true,
        centerLat: true,
        centerLng: true,
        radius: true
      }
    });

    // Generate list of YYYY-MM-DD between startDate and endDate in GMT+7
    const dateList: string[] = [];
    const curDate = new Date(rangeStart.getTime());
    while (curDate.getTime() <= rangeEnd.getTime() + 1000) {
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(curDate);
      if (!dateList.includes(dateStr)) {
        dateList.push(dateStr);
      }
      curDate.setDate(curDate.getDate() + 1);
    }

    // Query Exempt Days Off for EXEMPT employees in the date range
    const exemptDaysOff = await prisma.exemptDayOff.findMany({
      where: {
        organizationId: authUser.organizationId,
        userId: { in: userIds },
        date: { gte: dateList[0], lte: dateList[dateList.length - 1] }
      },
      select: {
        userId: true,
        date: true,
        note: true
      }
    });

    const exemptDaysByUserId = new Map<string, string[]>();
    for (const ed of exemptDaysOff) {
      const list = exemptDaysByUserId.get(ed.userId) || [];
      list.push(ed.date);
      exemptDaysByUserId.set(ed.userId, list);
    }

    // Helper: Map lat/lng to Geofence Name
    const getGeofenceName = (lat?: number | null, lng?: number | null): string => {
      if (lat == null || lng == null) return '-';
      for (const fence of geofences) {
        if (fence.polygon) {
          const coords = (fence.polygon as any)?.coordinates?.[0];
          if (coords && isPointInPolygon(lat, lng, coords)) {
            return fence.name;
          }
        }
        if (fence.centerLat != null && fence.centerLng != null && fence.radius) {
          const R = 6371000;
          const dLat = (lat - fence.centerLat) * Math.PI / 180;
          const dLon = (lng - fence.centerLng) * Math.PI / 180;
          const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                    Math.cos(fence.centerLat * Math.PI / 180) * Math.cos(lat * Math.PI / 180) *
                    Math.sin(dLon / 2) * Math.sin(dLon / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (R * c <= fence.radius) {
            return fence.name;
          }
        }
      }
      return 'Ngoài điểm';
    };

    // Helper format VN time HH:mm
    const formatTimeVN = (dateObj?: Date | null): string | null => {
      if (!dateObj) return null;
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date(dateObj));
    };

    // Index attendances by `userId_dateStr`
    const attendancesByKey = new Map<string, typeof attendances>();
    for (const att of attendances) {
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date(att.startTime));
      const key = `${att.userId}_${dateStr}`;
      const list = attendancesByKey.get(key) || [];
      list.push(att);
      attendancesByKey.set(key, list);
    }

    // Index checkins by `userId_dateStr`
    const checkinsByKey = new Map<string, typeof checkins>();
    for (const chk of checkins) {
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date(chk.deviceTime));
      const key = `${chk.userId}_${dateStr}`;
      const list = checkinsByKey.get(key) || [];
      list.push(chk);
      checkinsByKey.set(key, list);
    }

    const todayStr = getTodayDateStringGMT7();

    const details: any[] = [];
    const summaryMap = new Map<string, {
      userId: string;
      employeeCode: string;
      fullName: string;
      department: string;
      attendanceMode: string;
      attendanceExemptNote: string | null;
      totalWorkDays: number;
      lateCount: number;
      totalWorkHours: number;
      totalOvertimeHours: number;
      approvedLeaveDays: number;
      unauthorizedLeaveDays: number;
      forgotEndShiftDays: number;
    }>();

    for (const u of users) {
      summaryMap.set(u.id, {
        userId: u.id,
        employeeCode: u.employeeCode || u.username,
        fullName: u.fullName || u.username,
        department: u.department || 'Chưa phân bổ',
        attendanceMode: u.attendanceMode || 'NORMAL',
        attendanceExemptNote: u.attendanceExemptNote || null,
        totalWorkDays: 0,
        lateCount: 0,
        totalWorkHours: 0,
        totalOvertimeHours: 0,
        approvedLeaveDays: 0,
        unauthorizedLeaveDays: 0,
        forgotEndShiftDays: 0,
      });
    }

    // Process each employee and each date
    for (const u of users) {
      const userSum = summaryMap.get(u.id)!;

      for (const dStr of dateList) {
        const key = `${u.id}_${dStr}`;
        const dayAtts = attendancesByKey.get(key) || [];
        const dayChks = checkinsByKey.get(key) || [];

        // Check if employee has approved leave covering this day
        const [dy, dm, dd] = dStr.split('-').map(Number);
        const curDayTime = new Date(Date.UTC(dy, dm - 1, dd)).getTime();

        const hasLeave = leaves.some(l => {
          if (l.userId !== u.id) return false;
          const lStart = new Date(l.startDate).getTime();
          const lEnd = new Date(l.endDate).getTime();
          return curDayTime >= lStart && curDayTime <= lEnd;
        });

        // Special handling for EXEMPT attendance mode (Flexible schedule, Founder approved)
        const isExempt = u.attendanceMode === 'EXEMPT';
        if (isExempt) {
          // Bỏ qua ngày trước ngày vào làm hoặc tài khoản không hoạt động
          if (!u.isActive) continue;
          const userCreatedDateStr = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
          }).format(new Date(u.createdAt));
          if (dStr < userCreatedDateStr) continue;

          const firstAtt = dayAtts[0];
          const lastAtt = dayAtts[dayAtts.length - 1];
          const shiftStart = firstAtt?.startTime || dayChks[0]?.deviceTime || null;
          let shiftEnd: Date | null = null;
          if (lastAtt && lastAtt.endTime) {
            shiftEnd = lastAtt.endTime;
          } else if (dayChks.length > 1) {
            shiftEnd = dayChks[dayChks.length - 1].deviceTime;
          }

          // Dùng hàm dùng chung calcExemptOvertime
          const actualOvertimeHours = calcExemptOvertime(shiftStart, shiftEnd);

          const chkLoc = dayChks[0] || (firstAtt ? { latitude: firstAtt.startLatitude, longitude: firstAtt.startLongitude } : null);
          const locationName = getGeofenceName(chkLoc?.latitude, chkLoc?.longitude);

          const monthStr = dStr.substring(0, 7);
          const userDeclaredDays = (exemptDaysByUserId.get(u.id) || []).filter(d => d.startsWith(monthStr));
          const dayOffCheck = isExemptScheduledDayOff(dStr, userDeclaredDays);

          // Bỏ fallback giờ giả 08:00/17:30 - chỉ dùng dữ liệu thật hoặc '-'
          const checkinTime = formatTimeVN(shiftStart) || '-';
          const checkoutTime = formatTimeVN(shiftEnd) || '-';

          if (dayOffCheck.isDayOff) {
            if (actualOvertimeHours > 0) {
              userSum.totalOvertimeHours = Math.round((userSum.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
            }
            let dayOffNote = 'Nghỉ định kỳ (Khai báo linh hoạt)';
            if (actualOvertimeHours > 0) {
              dayOffNote = 'Nghỉ định kỳ (Có tăng ca thực tế)';
            } else if (dayOffCheck.isDefaultFallback) {
              dayOffNote = 'Nghỉ định kỳ (chưa khai báo, dùng mặc định)';
            }

            if (dStr <= todayStr || actualOvertimeHours > 0 || shiftStart) {
              details.push({
                date: dStr,
                userId: u.id,
                employeeCode: u.employeeCode || u.username,
                fullName: u.fullName || u.username,
                department: u.department || 'Chưa phân bổ',
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 0,
                overtimeHours: actualOvertimeHours,
                locationName: locationName !== '-' ? locationName : '-',
                leaveType: null,
                isForgotEndShift: false,
                statusNote: dayOffNote,
                attendanceMode: 'EXEMPT'
              });
            }
            continue;
          }

          // Working days for EXEMPT: chỉ tính ngày trong quá khứ và hiện tại (không điền công ngày tương lai)
          if (dStr <= todayStr) {
            const loc = locationName !== '-' ? locationName : 'Linh hoạt / Remote';

            if (hasLeave) {
              // Nghỉ phép: không cộng chồng totalWorkDays/workHours, chỉ cộng approvedLeaveDays
              userSum.approvedLeaveDays += 1;
              if (actualOvertimeHours > 0) {
                userSum.totalOvertimeHours = Math.round((userSum.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
              }

              details.push({
                date: dStr,
                userId: u.id,
                employeeCode: u.employeeCode || u.username,
                fullName: u.fullName || u.username,
                department: u.department || 'Chưa phân bổ',
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 0,
                overtimeHours: actualOvertimeHours,
                locationName: loc,
                leaveType: 'P',
                isForgotEndShift: false,
                statusNote: actualOvertimeHours > 0 ? 'Nghỉ phép (P) - Có tăng ca' : 'Nghỉ phép (P)',
                attendanceMode: 'EXEMPT'
              });
            } else {
              userSum.totalWorkDays += 1;
              userSum.totalWorkHours = Math.round((userSum.totalWorkHours + 8.0) * 100) / 100;
              if (actualOvertimeHours > 0) {
                userSum.totalOvertimeHours = Math.round((userSum.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
              }

              let note = u.attendanceExemptNote ? `Miễn chấm công (${u.attendanceExemptNote})` : 'Miễn chấm công (Founder duyệt)';
              if (actualOvertimeHours > 0) {
                note += ' - Tăng ca';
              }

              details.push({
                date: dStr,
                userId: u.id,
                employeeCode: u.employeeCode || u.username,
                fullName: u.fullName || u.username,
                department: u.department || 'Chưa phân bổ',
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 8.0,
                overtimeHours: actualOvertimeHours,
                locationName: loc,
                leaveType: null,
                isForgotEndShift: false,
                statusNote: note,
                attendanceMode: 'EXEMPT'
              });
            }
          }
          continue;
        }

        // Day of week in VN using getVNUTCDayOfWeek (0 = Sunday), server timezone-agnostic
        const dayOfWeek = getVNUTCDayOfWeek(dStr);
        const isWeekend = dayOfWeek === 0;

        if (dayAtts.length === 0 && dayChks.length === 0) {
          if (hasLeave) {
            userSum.approvedLeaveDays += 1;
            details.push({
              date: dStr,
              userId: u.id,
              employeeCode: u.employeeCode || u.username,
              fullName: u.fullName || u.username,
              department: u.department || 'Chưa phân bổ',
              checkinTime: null,
              checkoutTime: null,
              isLate: false,
              workHours: 0,
              overtimeHours: 0,
              locationName: '-',
              leaveType: 'P',
              isForgotEndShift: false,
              statusNote: 'Nghỉ phép (P)'
            });
          } else if (!isWeekend && dStr <= todayStr) {
            userSum.unauthorizedLeaveDays += 1;
            details.push({
              date: dStr,
              userId: u.id,
              employeeCode: u.employeeCode || u.username,
              fullName: u.fullName || u.username,
              department: u.department || 'Chưa phân bổ',
              checkinTime: null,
              checkoutTime: null,
              isLate: false,
              workHours: 0,
              overtimeHours: 0,
              locationName: '-',
              leaveType: null,
              isForgotEndShift: false,
              statusNote: 'Vắng không phép'
            });
          }
          continue;
        }

        // Has activity on this day
        const firstAtt = dayAtts[0];
        const lastAtt = dayAtts[dayAtts.length - 1];
        const shiftStart = firstAtt?.startTime || dayChks[0]?.deviceTime || null;
        let shiftEnd: Date | null = null;
        if (lastAtt && lastAtt.endTime) {
          shiftEnd = lastAtt.endTime;
        } else if (dayChks.length > 1) {
          shiftEnd = dayChks[dayChks.length - 1].deviceTime;
        }

        const {
          isLate,
          isForgotEndShift,
          workHours: dayWorkHours,
          overtimeHours: dayOvertimeHours
        } = calculateDayWorkMetrics({
          shiftStart,
          shiftEnd,
          dateStr: dStr,
          todayStr,
        });

        if (dayWorkHours > 0 || dayOvertimeHours > 0 || shiftStart) {
          userSum.totalWorkDays += 1;
        }
        if (isLate) {
          userSum.lateCount += 1;
        }
        if (isForgotEndShift) {
          userSum.forgotEndShiftDays += 1;
        }
        userSum.totalWorkHours = Math.round((userSum.totalWorkHours + dayWorkHours) * 100) / 100;
        userSum.totalOvertimeHours = Math.round((userSum.totalOvertimeHours + dayOvertimeHours) * 100) / 100;

        // Checkin location
        const chkLoc = dayChks[0] || (firstAtt ? { latitude: firstAtt.startLatitude, longitude: firstAtt.startLongitude } : null);
        const locationName = getGeofenceName(chkLoc?.latitude, chkLoc?.longitude);

        let note = 'Bình thường';
        if (isLate && dayOvertimeHours > 0) note = 'Đi trễ & Tăng ca';
        else if (isLate) note = 'Đi trễ';
        else if (dayOvertimeHours > 0) note = 'Tăng ca';
        if (isForgotEndShift) note += (note ? ', Quên kết thúc ca' : 'Quên kết thúc ca');

        details.push({
          date: dStr,
          userId: u.id,
          employeeCode: u.employeeCode || u.username,
          fullName: u.fullName || u.username,
          department: u.department || 'Chưa phân bổ',
          checkinTime: formatTimeVN(shiftStart),
          checkoutTime: formatTimeVN(shiftEnd),
          isLate,
          workHours: dayWorkHours,
          overtimeHours: dayOvertimeHours,
          locationName,
          leaveType: hasLeave ? 'P' : null,
          isForgotEndShift,
          statusNote: hasLeave ? 'Nghỉ phép (P)' : note
        });
      }
    }

    const summary = Array.from(summaryMap.values());

    res.json({
      summary,
      details,
      meta: {
        startDate,
        endDate,
        totalUsers: users.length,
        generatedAt: new Date().toISOString()
      }
    });

  } catch (error: any) {
    console.error('[Timesheet Range] Error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

interface ReportCacheEntry {
  data: any;
  expiresAt: number;
}
const reportSummaryCache = new Map<string, ReportCacheEntry>();
const MAX_CACHE_ENTRIES = 100;
let reportCacheHits = 0;
let reportCacheMisses = 0;

function getCachedReport(key: string): any | null {
  const entry = reportSummaryCache.get(key);
  if (!entry) {
    reportCacheMisses++;
    return null;
  }
  if (Date.now() > entry.expiresAt) {
    reportSummaryCache.delete(key);
    reportCacheMisses++;
    return null;
  }
  reportCacheHits++;
  return entry.data;
}

function setCachedReport(key: string, data: any, ttlMs: number = 45000) {
  if (reportSummaryCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = reportSummaryCache.keys().next().value;
    if (firstKey) reportSummaryCache.delete(firstKey);
  }
  reportSummaryCache.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
  });
}

export function getReportSummaryCacheStats() {
  const total = reportCacheHits + reportCacheMisses;
  return {
    size: reportSummaryCache.size,
    maxItems: MAX_CACHE_ENTRIES,
    hits: reportCacheHits,
    misses: reportCacheMisses,
    hitRatio: total > 0 ? Number((reportCacheHits / total).toFixed(3)) : 0
  };
}

export const getPeriodReportSummary = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { from, to, groupBy = 'user', department, team, refresh } = req.query;

    if (!from || typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
        !to || typeof to !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return res.status(400).json({ error: 'Tham số from và to không hợp lệ (YYYY-MM-DD)' });
    }

    const { start: rangeStart } = getDayBoundsGMT7(from);
    const { end: rangeEnd } = getDayBoundsGMT7(to);

    if (isNaN(rangeStart.getTime()) || isNaN(rangeEnd.getTime())) {
      return res.status(400).json({ error: 'Giá trị ngày không hợp lệ' });
    }

    if (rangeStart.getTime() > rangeEnd.getTime()) {
      return res.status(400).json({ error: 'Ngày bắt đầu (from) phải trước hoặc bằng ngày kết thúc (to)' });
    }

    const todayStr = getTodayDateStringGMT7();
    const { end: todayEnd } = getDayBoundsGMT7(todayStr);

    if (rangeEnd.getTime() > todayEnd.getTime()) {
      return res.status(400).json({ error: 'Ngày kết thúc không được vượt quá ngày hôm nay' });
    }

    const diffDays = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    if (diffDays > 62) {
      return res.status(400).json({ error: 'Khoảng thời gian tối đa cho báo cáo là 62 ngày (khoảng 2 tháng)' });
    }

    const validGroupBy = ['user', 'team', 'department'].includes(groupBy as string)
      ? (groupBy as string)
      : 'user';

    // In-memory cache check
    const cacheKey = `${authUser.organizationId}_${authUser.id}_${from}_${to}_${validGroupBy}_${department || 'ALL'}_${team || 'ALL'}`;
    const shouldBypassCache = refresh === '1' || refresh === 'true';

    if (!shouldBypassCache) {
      const cached = getCachedReport(cacheKey);
      if (cached) {
        return res.json({ ...cached, meta: { ...cached.meta, cached: true } });
      }
    }

    // RBAC Scopes
    const userScope = await authService.resolveScope(authUser, 'reports.view', 'User');
    const attendanceScope = await authService.resolveScope(authUser, 'reports.view', 'Attendance');
    const leaveScope = await authService.resolveScope(authUser, 'reports.view', 'LeaveRequest');

    const userWhere: any = {
      AND: [
        { role: { in: ['USER', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope
      ]
    };
    if (department && typeof department === 'string' && department !== 'ALL') {
      userWhere.AND.push({ department });
    }
    if (team && typeof team === 'string' && team !== 'ALL') {
      userWhere.AND.push({ teamId: team });
    }

    // Parallel queries via Promise.all
    const [users, attendances, leaves, exemptDaysOff] = await Promise.all([
      prisma.user.findMany({
        where: userWhere,
        select: {
          id: true,
          username: true,
          fullName: true,
          employeeCode: true,
          departmentId: true,
          teamId: true,
          department: true,
          team: { select: { id: true, name: true } },
          orgDepartment: { select: { id: true, name: true } },
          attendanceMode: true,
          attendanceExemptNote: true,
          createdAt: true,
          isActive: true
        },
        orderBy: [{ department: 'asc' }, { fullName: 'asc' }]
      }),

      prisma.attendance.findMany({
        where: {
          AND: [
            { startTime: { gte: rangeStart, lte: rangeEnd } },
            { user: userWhere },
            attendanceScope
          ]
        },
        select: {
          id: true,
          userId: true,
          startTime: true,
          endTime: true
        },
        orderBy: { startTime: 'asc' }
      }),

      prisma.leaveRequest.findMany({
        where: {
          AND: [
            { status: 'APPROVED' },
            { startDate: { lte: rangeEnd } },
            { endDate: { gte: rangeStart } },
            { user: userWhere },
            leaveScope
          ]
        },
        select: {
          id: true,
          userId: true,
          startDate: true,
          endDate: true,
          type: true
        }
      }),

      prisma.exemptDayOff.findMany({
        where: {
          organizationId: authUser.organizationId,
          date: { gte: from as string, lte: to as string }
        },
        select: {
          userId: true,
          date: true,
          note: true
        }
      })
    ]);

    const exemptDaysByUserId = new Map<string, string[]>();
    for (const ed of exemptDaysOff) {
      const list = exemptDaysByUserId.get(ed.userId) || [];
      list.push(ed.date);
      exemptDaysByUserId.set(ed.userId, list);
    }

    // Build list of dates
    const dateList: string[] = [];
    const curDate = new Date(rangeStart.getTime());
    while (curDate.getTime() <= rangeEnd.getTime() + 1000) {
      const dStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(curDate);
      if (!dateList.includes(dStr)) {
        dateList.push(dStr);
      }
      curDate.setDate(curDate.getDate() + 1);
    }

    // Index attendances by `userId_dateStr`
    const attendancesByKey = new Map<string, typeof attendances>();
    for (const att of attendances) {
      const dStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date(att.startTime));
      const key = `${att.userId}_${dStr}`;
      const list = attendancesByKey.get(key) || [];
      list.push(att);
      attendancesByKey.set(key, list);
    }

    // Daily trend tracking map
    const dailyTrendMap = new Map<string, { date: string; workHours: number; overtimeHours: number; lateCount: number }>();
    for (const dStr of dateList) {
      dailyTrendMap.set(dStr, { date: dStr, workHours: 0, overtimeHours: 0, lateCount: 0 });
    }

    // Per user stats map
    const userStatsMap = new Map<string, {
      userId: string;
      fullName: string;
      employeeCode: string;
      departmentId: string | null;
      departmentName: string;
      teamId: string | null;
      teamName: string;
      totalWorkDays: number;
      lateCount: number;
      totalWorkHours: number;
      totalOvertimeHours: number;
      approvedLeaveDays: number;
      unauthorizedLeaveDays: number;
      forgotEndShiftDays: number;
    }>();

    for (const u of users) {
      userStatsMap.set(u.id, {
        userId: u.id,
        fullName: u.fullName || u.username,
        employeeCode: u.employeeCode || u.username,
        departmentId: u.departmentId || null,
        departmentName: u.department || u.orgDepartment?.name || 'Chưa phân bổ',
        teamId: u.teamId || null,
        teamName: u.team?.name || 'Chưa phân đội',
        totalWorkDays: 0,
        lateCount: 0,
        totalWorkHours: 0,
        totalOvertimeHours: 0,
        approvedLeaveDays: 0,
        unauthorizedLeaveDays: 0,
        forgotEndShiftDays: 0,
      });
    }

    const now = new Date();

    for (const u of users) {
      const stats = userStatsMap.get(u.id)!;

      for (const dStr of dateList) {
        const key = `${u.id}_${dStr}`;
        const dayAtts = attendancesByKey.get(key) || [];

        // Leave check for this day
        const [dy, dm, dd] = dStr.split('-').map(Number);
        const curDayTime = new Date(Date.UTC(dy, dm - 1, dd)).getTime();

        const hasLeave = leaves.some(l => {
          if (l.userId !== u.id) return false;
          const lStart = new Date(l.startDate).getTime();
          const lEnd = new Date(l.endDate).getTime();
          return curDayTime >= lStart && curDayTime <= lEnd;
        });

        // Special handling for EXEMPT attendance mode in analytics
        const isExempt = u.attendanceMode === 'EXEMPT';
        if (isExempt) {
          // Bỏ qua ngày trước ngày vào làm hoặc tài khoản không hoạt động
          if (!u.isActive) continue;
          const userCreatedDateStr = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
          }).format(new Date(u.createdAt));
          if (dStr < userCreatedDateStr) continue;

          const firstAtt = dayAtts[0];
          const lastAtt = dayAtts[dayAtts.length - 1];
          const shiftStart = firstAtt ? firstAtt.startTime : null;
          const shiftEnd = (lastAtt && lastAtt.endTime) ? lastAtt.endTime : null;

          // Dùng hàm dùng chung calcExemptOvertime
          const actualOvertimeHours = calcExemptOvertime(shiftStart, shiftEnd);

          const monthStr = dStr.substring(0, 7);
          const userDeclaredDays = (exemptDaysByUserId.get(u.id) || []).filter(d => d.startsWith(monthStr));
          const dayOffCheck = isExemptScheduledDayOff(dStr, userDeclaredDays);

          if (dayOffCheck.isDayOff) {
            if (actualOvertimeHours > 0) {
              stats.totalOvertimeHours = Math.round((stats.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
              const trend = dailyTrendMap.get(dStr);
              if (trend) trend.overtimeHours = Math.round((trend.overtimeHours + actualOvertimeHours) * 100) / 100;
            }
            continue;
          }

          if (dStr <= todayStr) {
            if (hasLeave) {
              // Nghỉ phép: không cộng chồng totalWorkDays/workHours, chỉ cộng approvedLeaveDays
              stats.approvedLeaveDays += 1;
              if (actualOvertimeHours > 0) {
                stats.totalOvertimeHours = Math.round((stats.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
                const trend = dailyTrendMap.get(dStr);
                if (trend) {
                  trend.overtimeHours = Math.round((trend.overtimeHours + actualOvertimeHours) * 100) / 100;
                }
              }
            } else {
              stats.totalWorkDays += 1;
              stats.totalWorkHours = Math.round((stats.totalWorkHours + 8.0) * 100) / 100;
              if (actualOvertimeHours > 0) {
                stats.totalOvertimeHours = Math.round((stats.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
              }
              const trend = dailyTrendMap.get(dStr);
              if (trend) {
                trend.workHours = Math.round((trend.workHours + 8.0) * 100) / 100;
                if (actualOvertimeHours > 0) {
                  trend.overtimeHours = Math.round((trend.overtimeHours + actualOvertimeHours) * 100) / 100;
                }
              }
            }
          }
          continue;
        }

        const dayOfWeek = getVNUTCDayOfWeek(dStr);
        const isSunday = dayOfWeek === 0;
        const isPastDay = dStr < todayStr;

        if (dayAtts.length === 0) {
          if (hasLeave) {
            stats.approvedLeaveDays += 1;
          } else if (!isSunday && isPastDay) {
            // Không tính vắng cho ngày hôm nay chưa kết thúc
            stats.unauthorizedLeaveDays += 1;
          }
          continue;
        }

        // Has attendance records
        const firstAtt = dayAtts[0];
        const lastAtt = dayAtts[dayAtts.length - 1];
        const shiftStart = firstAtt.startTime;
        const shiftEnd = lastAtt.endTime;

        const dayMetrics = calculateDayWorkMetrics({
          shiftStart,
          shiftEnd,
          dateStr: dStr,
          todayStr,
          now
        });

        if (dayMetrics.isWorkingShift) {
          stats.totalWorkDays += 1;
        }
        if (dayMetrics.isLate) {
          stats.lateCount += 1;
        }
        if (dayMetrics.isForgotEndShift) {
          stats.forgotEndShiftDays += 1;
        }

        stats.totalWorkHours = Math.round((stats.totalWorkHours + dayMetrics.workHours) * 100) / 100;
        stats.totalOvertimeHours = Math.round((stats.totalOvertimeHours + dayMetrics.overtimeHours) * 100) / 100;

        // Add to daily trend
        const trend = dailyTrendMap.get(dStr);
        if (trend) {
          trend.workHours = Math.round((trend.workHours + dayMetrics.workHours) * 100) / 100;
          trend.overtimeHours = Math.round((trend.overtimeHours + dayMetrics.overtimeHours) * 100) / 100;
          if (dayMetrics.isLate) trend.lateCount += 1;
        }
      }
    }

    // Global overview calculation
    let totalWorkHours = 0;
    let totalOvertimeHours = 0;
    let lateCount = 0;
    let approvedLeaveDays = 0;
    let unauthorizedLeaveDays = 0;
    let totalWorkDays = 0;
    let forgotEndShiftDays = 0;

    for (const stats of userStatsMap.values()) {
      totalWorkHours += stats.totalWorkHours;
      totalOvertimeHours += stats.totalOvertimeHours;
      lateCount += stats.lateCount;
      approvedLeaveDays += stats.approvedLeaveDays;
      unauthorizedLeaveDays += stats.unauthorizedLeaveDays;
      totalWorkDays += stats.totalWorkDays;
      forgotEndShiftDays += stats.forgotEndShiftDays;
    }

    totalWorkHours = Math.round(totalWorkHours * 100) / 100;
    totalOvertimeHours = Math.round(totalOvertimeHours * 100) / 100;
    const onTimeRate = totalWorkDays > 0
      ? Math.round(((totalWorkDays - lateCount) / totalWorkDays) * 1000) / 10
      : 100;

    const overview = {
      totalWorkHours,
      totalOvertimeHours,
      lateCount,
      onTimeRate,
      approvedLeaveDays,
      unauthorizedLeaveDays,
      forgotEndShiftDays,
      totalWorkDays,
      totalEmployees: users.length,
    };

    // Build breakdown based on groupBy
    let breakdown: any[] = [];

    if (validGroupBy === 'user') {
      breakdown = Array.from(userStatsMap.values()).map(s => {
        const userOnTime = s.totalWorkDays > 0
          ? Math.round(((s.totalWorkDays - s.lateCount) / s.totalWorkDays) * 1000) / 10
          : 100;
        return {
          id: s.userId,
          name: s.fullName,
          employeeCode: s.employeeCode,
          department: s.departmentName,
          team: s.teamName,
          totalWorkDays: s.totalWorkDays,
          lateCount: s.lateCount,
          totalWorkHours: s.totalWorkHours,
          totalOvertimeHours: s.totalOvertimeHours,
          approvedLeaveDays: s.approvedLeaveDays,
          unauthorizedLeaveDays: s.unauthorizedLeaveDays,
          forgotEndShiftDays: s.forgotEndShiftDays,
          onTimeRate: userOnTime
        };
      });
    } else if (validGroupBy === 'team') {
      const teamMap = new Map<string, {
        id: string;
        name: string;
        department: string;
        memberCount: number;
        totalWorkDays: number;
        lateCount: number;
        totalWorkHours: number;
        totalOvertimeHours: number;
        approvedLeaveDays: number;
        unauthorizedLeaveDays: number;
        forgotEndShiftDays: number;
      }>();

      for (const s of userStatsMap.values()) {
        const tKey = s.teamId || `dept_${s.departmentId || 'none'}`;
        const existing = teamMap.get(tKey);
        if (!existing) {
          teamMap.set(tKey, {
            id: s.teamId || 'NO_TEAM',
            name: s.teamName,
            department: s.departmentName,
            memberCount: 1,
            totalWorkDays: s.totalWorkDays,
            lateCount: s.lateCount,
            totalWorkHours: s.totalWorkHours,
            totalOvertimeHours: s.totalOvertimeHours,
            approvedLeaveDays: s.approvedLeaveDays,
            unauthorizedLeaveDays: s.unauthorizedLeaveDays,
            forgotEndShiftDays: s.forgotEndShiftDays
          });
        } else {
          existing.memberCount += 1;
          existing.totalWorkDays += s.totalWorkDays;
          existing.lateCount += s.lateCount;
          existing.totalWorkHours = Math.round((existing.totalWorkHours + s.totalWorkHours) * 100) / 100;
          existing.totalOvertimeHours = Math.round((existing.totalOvertimeHours + s.totalOvertimeHours) * 100) / 100;
          existing.approvedLeaveDays += s.approvedLeaveDays;
          existing.unauthorizedLeaveDays += s.unauthorizedLeaveDays;
          existing.forgotEndShiftDays += s.forgotEndShiftDays;
        }
      }

      breakdown = Array.from(teamMap.values()).map(t => ({
        ...t,
        onTimeRate: t.totalWorkDays > 0 ? Math.round(((t.totalWorkDays - t.lateCount) / t.totalWorkDays) * 1000) / 10 : 100
      }));
    } else if (validGroupBy === 'department') {
      const deptMap = new Map<string, {
        id: string;
        name: string;
        memberCount: number;
        totalWorkDays: number;
        lateCount: number;
        totalWorkHours: number;
        totalOvertimeHours: number;
        approvedLeaveDays: number;
        unauthorizedLeaveDays: number;
        forgotEndShiftDays: number;
      }>();

      for (const s of userStatsMap.values()) {
        const dKey = s.departmentName;
        const existing = deptMap.get(dKey);
        if (!existing) {
          deptMap.set(dKey, {
            id: s.departmentId || dKey,
            name: dKey,
            memberCount: 1,
            totalWorkDays: s.totalWorkDays,
            lateCount: s.lateCount,
            totalWorkHours: s.totalWorkHours,
            totalOvertimeHours: s.totalOvertimeHours,
            approvedLeaveDays: s.approvedLeaveDays,
            unauthorizedLeaveDays: s.unauthorizedLeaveDays,
            forgotEndShiftDays: s.forgotEndShiftDays
          });
        } else {
          existing.memberCount += 1;
          existing.totalWorkDays += s.totalWorkDays;
          existing.lateCount += s.lateCount;
          existing.totalWorkHours = Math.round((existing.totalWorkHours + s.totalWorkHours) * 100) / 100;
          existing.totalOvertimeHours = Math.round((existing.totalOvertimeHours + s.totalOvertimeHours) * 100) / 100;
          existing.approvedLeaveDays += s.approvedLeaveDays;
          existing.unauthorizedLeaveDays += s.unauthorizedLeaveDays;
          existing.forgotEndShiftDays += s.forgotEndShiftDays;
        }
      }

      breakdown = Array.from(deptMap.values()).map(d => ({
        ...d,
        onTimeRate: d.totalWorkDays > 0 ? Math.round(((d.totalWorkDays - d.lateCount) / d.totalWorkDays) * 1000) / 10 : 100
      }));
    }

    const dailyTrends = Array.from(dailyTrendMap.values());

    const responsePayload = {
      overview,
      breakdown,
      dailyTrends,
      notes: [
        'Chưa trừ ngày lễ toàn quốc (chỉ tính Chủ nhật là ngày nghỉ).',
        'Ca làm qua đêm được tính theo ngày bắt đầu ca.',
        'Ngày hôm nay chưa kết thúc không tính vắng; ca đang mở tạm tính đến thời điểm hiện tại.'
      ],
      meta: {
        from,
        to,
        groupBy: validGroupBy,
        days: diffDays,
        totalRecords: breakdown.length,
        cached: false,
        generatedAt: new Date().toISOString()
      }
    };

    setCachedReport(cacheKey, responsePayload, 45000);

    res.json(responsePayload);
  } catch (error: any) {
    console.error('[Period Report Summary] Error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

