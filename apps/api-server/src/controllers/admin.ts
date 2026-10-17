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

export { getDashboard } from './admin/timesheet-reports.controller';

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

export { getDailyReconciliation } from './admin/timesheet-reports.controller';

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

export { cleanOldData } from './admin/maintenance.controller';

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

export { getTimesheetRange, getPeriodReportSummary, getReportSummaryCacheStats } from './admin/timesheet-reports.controller';
