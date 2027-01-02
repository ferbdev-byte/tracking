import { gpsVisibility, privateDeveloperEmployees } from '../../services/DeveloperGpsProjection';
import { privateLiveEmployees, canTrackLiveAt, liveSegmentStart } from '../../utils/liveTrackingPrivacy';
import { Response } from 'express';
import { prisma } from '../../db';
import { getDayBoundsGMT7, getTodayDateStringGMT7 } from '../../utils/timezone';
import { calculateEmployeeStatus, calculateDetailedTrackingStatus } from '@tracking/shared-types';
import { AuthorizedRequest } from '../../middleware/authorization';
import { authService } from './_shared';
import { dateQuerySchema } from '../../utils/validation';
import { sanitizeUserForViewer } from '../../utils/sanitizeUser';
import { privacyDay } from '../../utils/shiftPrivacy';
import { getTrackingPolicy } from '../../utils/trackingPolicy';
import { readLastUploadNetwork } from '../../utils/uploadNetwork';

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
        { role: { in: ['USER', 'STAFF', 'OFFICE', 'ADMIN', 'SUPER_ADMIN', 'IT'] } },
        userScope,
        // B257: a locked account is not on the team boards; ?all=1 keeps it for the timesheet export picker (former staff)
        ...(req.query.all === '1' ? [] : [{ isActive: true }])
      ]
    };

    // B255: two round trips to the database in all. Relation names and the newest points are read in the second, by id:
    // `rbacRole/orgDepartment/team` were read one after another, and distinct: ['userId'] pulled every stored point into the API.
    const [employees, attendances, latestTimes, checkinsToday, gpsStates] = await Promise.all([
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
            roleId: true,
            attendanceMode: true,
            attendanceExemptNote: true,
            hideAttendanceMode: true,
            allowTrackingWithoutShift: true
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
            lastHeartbeatAt: true,
            status: true, breaks: true, overtimeStart: true
          },
          orderBy: { startTime: 'desc' }
        });
        attendanceMs = Date.now() - s;
        return r;
      })(),
      (async () => {
        const s = Date.now();
        const r = await prisma.location.groupBy({
          by: ['userId'],
          _max: { deviceTime: true },
          where: {
            AND: [
              locationScope,
              { user: userWhere }
            ]
          }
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
      })(),
      gpsVisibility(authUser.organizationId)
    ]);

    if (employees.length === 0) {
      if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
        const totalMs = Date.now() - reqStart;
        console.log(`[perf] employees: users=${usersMs}ms attendance=0ms location=0ms checkin=0ms total=${totalMs}ms`);
      }
      return res.json([]);
    }

    const ids = (key: 'roleId' | 'departmentId' | 'teamId') => [...new Set(employees.map(e => e[key]).filter((v): v is string => !!v))];
    const [roles, departments, teams, latestLocations] = await Promise.all([
      prisma.role.findMany({ where: { id: { in: ids('roleId') }, OR: [{ organizationId: authUser.organizationId }, { organizationId: null }] }, select: { id: true, name: true } }),
      prisma.department.findMany({ where: { id: { in: ids('departmentId') }, organizationId: authUser.organizationId }, select: { id: true, name: true } }),
      prisma.team.findMany({ where: { id: { in: ids('teamId') }, organizationId: authUser.organizationId }, select: { id: true, name: true, departmentId: true } }),
      // the newest point of each employee, at the time the database found above (an empty OR matches nothing)
      prisma.location.findMany({
        where: {
          AND: [
            locationScope,
            { user: userWhere },
            { OR: latestTimes.map(g => ({ userId: g.userId, deviceTime: g._max.deviceTime! })) }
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
        orderBy: { deviceTime: 'desc' }
      })
    ]);
    const roleOf = new Map(roles.map(r => [r.id, r.name]));
    const departmentOf = new Map(departments.map(d => [d.id, d.name]));
    const teamOf = new Map(teams.map(t => [t.id, t]));
    // same match as the composite relation (team + organization + department): a team id left from another department shows no name
    const teamName = (e: typeof employees[0]) => { const t = e.teamId ? teamOf.get(e.teamId) : undefined; return t && t.departmentId === e.departmentId ? t.name : null; };

    // Build O(1) lookup maps
    const activeAttendanceMap = new Map<string, typeof attendances[0]>();
    const latestAttendanceMap = new Map<string, typeof attendances[0]>();
    const shiftsByUser = new Map<string, typeof attendances>();
    for (const att of attendances) {
      shiftsByUser.set(att.userId, [...(shiftsByUser.get(att.userId) || []), att]);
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
    const liveIds = new Set<string>();
    const result = employees.map(emp => {
      const activeAttendance = activeAttendanceMap.get(emp.id) || latestAttendanceMap.get(emp.id);
      const latestLoc = latestLocMap.get(emp.id);
      const latestGpsTimeMs = latestLoc ? latestLoc.deviceTime.getTime() : null;
      const latestServerReceiptTimeMs = latestLoc ? latestLoc.serverTime.getTime() : null;
      const checkinCount = checkinCountMap.get(emp.id) || 0;
      const lastCheckinTime = lastCheckinTimeMap.get(emp.id) || null;
      // Shared tracking rule (canTrackLiveAt): shift / overtime until 22:00 / allowTrackingWithoutShift in working hours.
      const liveSubject = { allowTrackingWithoutShift: emp.allowTrackingWithoutShift, shifts: shiftsByUser.get(emp.id) || [] };
      const confirmed = canTrackLiveAt(liveSubject, now);
      // Tracked without an open shift: measured from the start of the current live segment (07:30 / 13:00).
      const shiftless = confirmed && !activeAttendanceMap.has(emp.id);
      const trackingStartMs = shiftless ? liveSegmentStart(now) : activeAttendance ? activeAttendance.startTime.getTime() : null;
      const trackingEndMs = shiftless ? null : activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null;

      const statusResult = calculateEmployeeStatus(
        now,
        latestGpsTimeMs,
        trackingStartMs,
        trackingEndMs,
        latestServerReceiptTimeMs
      );

      const detailedTracking = calculateDetailedTrackingStatus(
        now,
        latestGpsTimeMs,
        trackingStartMs,
        trackingEndMs,
        !shiftless && activeAttendance?.lastHeartbeatAt ? activeAttendance.lastHeartbeatAt.getTime() : null,
        latestServerReceiptTimeMs
      );

      const empItem = {
        id: emp.id,
        name: emp.fullName || emp.username,
        username: emp.username,
        fullName: emp.fullName,
        employeeCode: emp.employeeCode,
        phone: emp.phone,
        email: emp.email,
        position: emp.position,
        department: (emp.departmentId && departmentOf.get(emp.departmentId)) || emp.department || 'Chưa phân ban',
        departmentId: emp.departmentId,
        team: teamName(emp),
        teamId: emp.teamId,
        role: emp.role,
        roleName: (emp.roleId && roleOf.get(emp.roleId)) || emp.role,
        avatarUrl: emp.avatarUrl,
        attendanceMode: emp.attendanceMode,
        attendanceExemptNote: emp.attendanceExemptNote,
        hideAttendanceMode: emp.hideAttendanceMode,
        allowTrackingWithoutShift: emp.allowTrackingWithoutShift ?? false,
        status: statusResult.status,
        statusReason: statusResult.reason,
        trackingStatus: detailedTracking.trackingStatus,
        trackingStatusLabel: detailedTracking.statusLabel,
        isLocationStale: detailedTracking.isStale,
        secondsSinceLastGps: detailedTracking.secondsSinceLastGps,
        shift: {
          status: activeAttendance
            ? (activeAttendance.endTime ? 'ENDED' : 'WORKING')
            : (emp.allowTrackingWithoutShift ? 'WORKING' : 'NOT_STARTED'),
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
      const displayStart = now < privacyDay(now).afternoon ? privacyDay(now).start : privacyDay(now).afternoon;
      const visible = confirmed && !!latestLoc && canTrackLiveAt(liveSubject, latestLoc.deviceTime) && latestLoc.deviceTime.getTime() >= Math.max(displayStart, shiftless ? 0 : activeAttendance!.startTime.getTime()) && latestLoc.deviceTime.getTime() <= now;
      if (visible) liveIds.add(emp.id);
      if (!visible) {
        const pending = getTrackingPolicy(now) === 'ALLOWED' && !!activeAttendance && !activeAttendance.endTime && !confirmed;
        return sanitizeUserForViewer({ ...empItem, checkinLocation: null, checkoutLocation: null, lastKnownLocation: null, lastLocation: null, lastSeen: null,
          trackingStatus: pending ? 'AFTERNOON_PENDING' : confirmed ? 'GPS_PENDING' : 'PRIVACY_PAUSED', trackingStatusLabel: pending ? 'Chưa xác nhận làm việc' : confirmed ? 'Chờ điểm GPS mới' : 'Tạm dừng để bảo vệ riêng tư',
          shift: { ...empItem.shift, status: activeAttendance?.status || empItem.shift.status } });
      }
      return sanitizeUserForViewer({ ...empItem, shift: { ...empItem.shift, status: activeAttendance?.status || empItem.shift.status } });
    });

    if (process.env.NODE_ENV === 'production' || process.env.PERF_LOG === '1') {
      const totalMs = Date.now() - reqStart;
      console.log(`[perf] employees: users=${usersMs}ms attendance=${attendanceMs}ms location=${locationMs}ms checkin=${checkinMs}ms total=${totalMs}ms`);
    }

    res.json(await privateDeveloperEmployees(privateLiveEmployees(result, now, employee => liveIds.has(employee.id)), authUser.organizationId, gpsStates));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getEmployeeHistory = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const parsed = dateQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }
    const { date } = parsed.data;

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
      select: {
        id: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        speed: true,
        heading: true,
        deviceTime: true,
        serverTime: true
      },
      orderBy: { deviceTime: 'asc' },
      take: 10000
    });

    const checkins = await prisma.checkin.findMany({
      where: {
        userId: id,
        deviceTime: { gte: start, lte: end }
      },
      select: {
        id: true,
        type: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        deviceTime: true,
        imageUrl: true
      },
      orderBy: { deviceTime: 'asc' },
      take: 500
    });

    const attendances = await prisma.attendance.findMany({
      where: {
        userId: id,
        startTime: { gte: start, lte: end }
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        startLatitude: true,
        startLongitude: true,
        startAccuracy: true,
        endLatitude: true,
        endLongitude: true,
        endAccuracy: true
      },
      orderBy: { startTime: 'asc' },
      take: 100
    });

    // B250: the network of the person's last GPS upload (never throws; null when none is known yet).
    const network = await readLastUploadNetwork(authUser.organizationId, id);

    res.json({ locations, checkins, attendances, network });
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

    // 1. Phân quyền dùng chung canAccessResource với /history
    const canView = await authService.canAccessResource(authUser, 'tracking.history', 'User', id);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // 2. Validate date định dạng và khoảng thời gian (không quá 90 ngày trước, không ở tương lai)
    const parsed = dateQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Missing or invalid date parameter (YYYY-MM-DD)' });
    }
    const { date } = parsed.data;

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
