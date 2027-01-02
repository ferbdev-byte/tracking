import { Response } from 'express';
import { prisma } from '../../db';
import { AuthorizedRequest } from '../../middleware/authorization';
import { getDayBoundsGMT7, getTodayDateStringGMT7 } from '../../utils/timezone';
import { 
  calculateDayWorkMetrics, 
  isExemptScheduledDayOff,
  automaticExemptSeed, 
  calcExemptOvertime, 
  getVNUTCDayOfWeek,
  getExemptStandardWorkDays,
  isShiftDay
} from '../../utils/workMetrics';
import { resolveForUsers } from '../../services/shiftPlans';
import { calculateEmployeeStatus, calculateDetailedTrackingStatus } from '@tracking/shared-types';
import { isPointInPolygon } from '../../utils/geo';
import { authService } from './_shared';
import { LRUCache } from 'lru-cache';
import { timesheetQuerySchema } from '../../utils/validation';
import { sanitizeUsersForViewer } from '../../utils/sanitizeUser';
import { gpsVisibility, privateDeveloperDashboard } from '../../services/DeveloperGpsProjection';
import { privateLiveDashboard, canTrackLiveAt, liveSegmentStart } from '../../utils/liveTrackingPrivacy';

const dashboardCache = new LRUCache<string, any>({
  max: 100,
  ttl: 5000, // 5 seconds cache
});

export const getDashboard = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const cacheKey = `dashboard_${authUser.id}_${authUser.organizationId}`;
    if (dashboardCache.has(cacheKey)) {
      const cached = dashboardCache.get(cacheKey);
      return res.json(await privateDeveloperDashboard(privateLiveDashboard(cached.data, Date.now(), cached.computedAt), authUser.organizationId));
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
        { role: { in: ['USER', 'STAFF', 'OFFICE', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope,
        { isActive: true } // B257: a locked account is not counted as staff or as "chưa vào ca"
      ]
    };

    // B255: one round trip in all. The names in the recent lists come from `users` (the same people, same filter), not from a
    // `user` relation read after each list, and the developer GPS states are read alongside instead of after.
    const [
      users,
      attendancesToday,
      checkinsToday,
      recentCheckins,
      recentAttendances,
      locations,
      gpsStates
    ] = await Promise.all([
      (async () => {
        const s = Date.now();
        const r = await prisma.user.findMany({
          where: userWhere,
          select: { id: true, allowTrackingWithoutShift: true, attendanceMode: true, username: true, fullName: true }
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
          select: { id: true, userId: true, startTime: true, endTime: true, lastHeartbeatAt: true, overtimeStart: true, breaks: true },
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
          imageUrl: true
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
          endTime: true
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
      })(),
      gpsVisibility(authUser.organizationId)
    ]);

    const totalEmployees = users.length;
    const userById = new Map(users.map(u => [u.id, u]));
    const nameOf = (userId: string) => { const u = userById.get(userId); return u ? u.fullName || u.username : ''; };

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
        userName: nameOf(c.userId),
        type: 'CHECK_IN',
        timestamp: c.deviceTime,
        latitude: c.latitude,
        longitude: c.longitude,
        hasPhoto: !!c.imageUrl
      })),
      ...recentAttendances.map(a => ({
        id: a.id + '_start',
        userId: a.userId,
        userName: nameOf(a.userId),
        type: 'START_SHIFT',
        timestamp: a.startTime
      })),
      ...recentAttendances.filter(a => a.endTime).map(a => ({
        id: a.id + '_end',
        userId: a.userId,
        userName: nameOf(a.userId),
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
    const shiftsByUser = new Map<string, typeof attendancesToday>();
    for (const att of attendancesToday) {
      shiftsByUser.set(att.userId, [...(shiftsByUser.get(att.userId) || []), att]);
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
    let exemptNotIn = 0; // EXEMPT people without a shift are not "chưa vào ca" (B179)

    const now = Date.now();

    users.forEach(u => {
      const uAttendance = activeAttendanceMap.get(u.id);
      if (uAttendance) checkedIn++;
      else if (u.attendanceMode === 'EXEMPT') exemptNotIn++;
      const latestGps = locMap.get(u.id);
      const latestGpsTimeMs = latestGps?.deviceTime ? latestGps.deviceTime.getTime() : null;
      const latestServerReceiptTimeMs = latestGps?.serverTime ? latestGps.serverTime.getTime() : null;
      // Shared tracking rule (canTrackLiveAt): live counts only for users trackable right now
      // (shift / overtime until 22:00 / allowTrackingWithoutShift in working hours).
      const liveAllowed = canTrackLiveAt({ allowTrackingWithoutShift: u.allowTrackingWithoutShift, shifts: shiftsByUser.get(u.id) || [] }, now);
      const shiftless = liveAllowed && !uAttendance;
      const trackingStartMs = shiftless ? liveSegmentStart(now) : uAttendance ? uAttendance.startTime.getTime() : null;

      const status = calculateEmployeeStatus(
        now,
        latestGpsTimeMs,
        trackingStartMs,
        uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null,
        latestServerReceiptTimeMs
      );

      const detailed = calculateDetailedTrackingStatus(
        now,
        latestGpsTimeMs,
        trackingStartMs,
        uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null,
        uAttendance && uAttendance.lastHeartbeatAt ? uAttendance.lastHeartbeatAt.getTime() : null,
        latestServerReceiptTimeMs
      );

      if (status.status === 'WORKING') working++;
      else if (status.status === 'IDLE') idle++;
      else offline++;

      const liveStatus = ['LIVE', 'RECENT', 'STALE', 'GPS_STALE_HEARTBEAT_RECENT'].includes(detailed.trackingStatus);
      if (liveStatus && !liveAllowed) { /* hidden: lunch, break, after hours (except overtime), not tracked */ }
      else if (detailed.trackingStatus === 'LIVE') liveCount++;
      else if (detailed.trackingStatus === 'RECENT') recentCount++;
      else if (detailed.trackingStatus === 'STALE' || detailed.trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT') staleCount++;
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
      notCheckedIn: Math.max(0, totalEmployees - checkedIn - exemptNotIn),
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

    dashboardCache.set(cacheKey, { data: responseData, computedAt: now });
    res.json(await privateDeveloperDashboard(privateLiveDashboard(responseData, now, now), authUser.organizationId, gpsStates));
  } catch (error) {
    console.error(error);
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
      where: { AND: [{ role: { in: ['USER', 'STAFF', 'OFFICE', 'ADMIN', 'SUPER_ADMIN'] } }, userScope] },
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



export const getTimesheetRange = (req: AuthorizedRequest, res: Response) => timesheetRange(req, res, false);
/** GET /me/timesheet — the same day-by-day công, always for the caller only (no reports.view needed). */
export const getMyTimesheet = (req: AuthorizedRequest, res: Response) => timesheetRange(req, res, true);

async function timesheetRange(req: AuthorizedRequest, res: Response, self: boolean) {
  try {
    const authUser = req.authUser!;
    const parsed = timesheetQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)' });
    }
    const { startDate, endDate } = parsed.data;
    const department = self ? undefined : parsed.data.department;
    const userId = self ? req.authUser!.id : parsed.data.userId;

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

    // RBAC Scopes (self: only the caller's own rows, in their organization)
    const own = { userId: authUser.id, organizationId: authUser.organizationId };
    const userScope = self ? { id: authUser.id, organizationId: authUser.organizationId } : await authService.resolveScope(authUser, 'reports.view', 'User');
    const attendanceScope = self ? own : await authService.resolveScope(authUser, 'reports.view', 'Attendance');
    const checkinScope = self ? own : await authService.resolveScope(authUser, 'reports.view', 'Checkin');
    const leaveScope = self ? own : await authService.resolveScope(authUser, 'reports.view', 'LeaveRequest');

    const userWhere: any = {
      AND: self ? [userScope] : [
        { role: { in: ['USER', 'STAFF', 'OFFICE', 'ADMIN', 'SUPER_ADMIN'] } },
        userScope
      ]
    };
    if (department && typeof department === 'string' && department !== 'ALL') {
      userWhere.AND.push({ department });
    }
    if (userId && typeof userId === 'string' && userId !== 'ALL') {
      userWhere.AND.push({ id: userId });
    }

    const rawUsers = await prisma.user.findMany({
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
        hideAttendanceMode: true,
        role: true,
        teamId: true,
        departmentId: true,
      },
      orderBy: [{ department: 'asc' }, { fullName: 'asc' }, { username: 'asc' }]
    });

    const rawUserMap = new Map(rawUsers.map(r => [r.id, r]));
    const users = sanitizeUsersForViewer(rawUsers);
    const shiftByUser = await resolveForUsers(prisma, authUser.organizationId, rawUsers);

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
      attendanceMode?: string;
      attendanceExemptNote?: string | null;
      totalWorkDays: number;
      lateCount: number;
      totalWorkHours: number;
      totalOvertimeHours: number;
      approvedLeaveDays: number;
      unauthorizedLeaveDays: number;
      forgotEndShiftDays: number;
      earlyLeaveCount: number;
    }>();

    for (const u of users) {
      const rawUser = rawUserMap.get(u.id);
      summaryMap.set(u.id, {
        userId: u.id,
        employeeCode: (u.employeeCode || u.username).toUpperCase(),
        fullName: u.fullName || u.username,
        department: u.department || 'Chưa phân bổ',
        ...(rawUser?.hideAttendanceMode ? {} : {
          attendanceMode: u.attendanceMode || 'NORMAL',
          attendanceExemptNote: u.attendanceExemptNote || null,
        }),
        totalWorkDays: 0,
        lateCount: 0,
        totalWorkHours: 0,
        totalOvertimeHours: 0,
        approvedLeaveDays: 0,
        unauthorizedLeaveDays: 0,
        forgotEndShiftDays: 0,
        earlyLeaveCount: 0,
      });
    }

    // Process each employee and each date
    for (const u of users) {
      const rawUser = rawUserMap.get(u.id);
      const userSum = summaryMap.get(u.id)!;
      const shift = shiftByUser.get(u.id);
      const displayEmployeeCode = (u.employeeCode || u.username).toUpperCase();
      const displayDepartment = u.department || 'Chưa phân bổ';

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
        const isExempt = (rawUser?.attendanceMode || u.attendanceMode) === 'EXEMPT';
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
          const dayOffCheck = isExemptScheduledDayOff(dStr, userDeclaredDays, automaticExemptSeed(rawUser));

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
                employeeCode: displayEmployeeCode,
                fullName: u.fullName || u.username,
                department: displayDepartment,
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 0,
                overtimeHours: actualOvertimeHours,
                locationName: locationName !== '-' ? locationName : '-',
                leaveType: null,
                isForgotEndShift: false,
                statusNote: rawUser?.hideAttendanceMode ? (actualOvertimeHours > 0 ? 'Tăng ca' : '') : dayOffNote,
                ...(rawUser?.hideAttendanceMode ? {} : { attendanceMode: 'EXEMPT' })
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
                employeeCode: displayEmployeeCode,
                fullName: u.fullName || u.username,
                department: displayDepartment,
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 0,
                overtimeHours: actualOvertimeHours,
                locationName: loc,
                leaveType: 'P',
                isForgotEndShift: false,
                statusNote: actualOvertimeHours > 0 ? 'Nghỉ phép (P) - Có tăng ca' : 'Nghỉ phép (P)',
                ...(rawUser?.hideAttendanceMode ? {} : { attendanceMode: 'EXEMPT' })
              });
            } else {
              userSum.totalWorkDays += 1;
              userSum.totalWorkHours = Math.round((userSum.totalWorkHours + 8.0) * 100) / 100;
              if (actualOvertimeHours > 0) {
                userSum.totalOvertimeHours = Math.round((userSum.totalOvertimeHours + actualOvertimeHours) * 100) / 100;
              }

              let note = rawUser?.hideAttendanceMode
                ? (actualOvertimeHours > 0 ? 'Tăng ca' : '')
                : (u.attendanceExemptNote ? `Miễn chấm công (${u.attendanceExemptNote})` : 'Miễn chấm công (Founder duyệt)');
              if (!rawUser?.hideAttendanceMode && actualOvertimeHours > 0) {
                note += ' - Tăng ca';
              }

              details.push({
                date: dStr,
                userId: u.id,
                employeeCode: displayEmployeeCode,
                fullName: u.fullName || u.username,
                department: displayDepartment,
                checkinTime,
                checkoutTime,
                isLate: false,
                workHours: 8.0,
                overtimeHours: actualOvertimeHours,
                locationName: loc,
                leaveType: null,
                isForgotEndShift: false,
                statusNote: note,
                ...(rawUser?.hideAttendanceMode ? {} : { attendanceMode: 'EXEMPT' })
              });
            }
          }
          continue;
        }

        // Absence only counts on the days the person's shift plan works (default: Monday-Saturday, as before)
        const isWeekend = shift ? !isShiftDay(shift, dStr) : getVNUTCDayOfWeek(dStr) === 0;

        if (dayAtts.length === 0 && dayChks.length === 0) {
          if (hasLeave) {
            userSum.approvedLeaveDays += 1;
            details.push({
              date: dStr,
              userId: u.id,
              employeeCode: displayEmployeeCode,
              fullName: u.fullName || u.username,
              department: displayDepartment,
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
              employeeCode: displayEmployeeCode,
              fullName: u.fullName || u.username,
              department: displayDepartment,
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
          overtimeHours: dayOvertimeHours,
          isEarlyLeave,
          earlyLeaveMinutes
        } = calculateDayWorkMetrics({
          shiftStart,
          shiftEnd,
          dateStr: dStr,
          todayStr,
          shift,
        });

        if (dayWorkHours > 0 || dayOvertimeHours > 0 || shiftStart) {
          userSum.totalWorkDays += 1;
        }
        if (isLate) {
          userSum.lateCount += 1;
        }
        if (isEarlyLeave && !hasLeave) {
          userSum.earlyLeaveCount += 1;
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
        if (isEarlyLeave) note = note === 'Bình thường' ? 'Về sớm' : `${note}, Về sớm`;
        if (isForgotEndShift) note += (note ? ', Quên kết thúc ca' : 'Quên kết thúc ca');

        details.push({
          date: dStr,
          userId: u.id,
          employeeCode: displayEmployeeCode,
          fullName: u.fullName || u.username,
          department: displayDepartment,
          checkinTime: formatTimeVN(shiftStart),
          checkoutTime: formatTimeVN(shiftEnd),
          isLate,
          isEarlyLeave,
          earlyLeaveMinutes,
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
}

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
        { role: { in: ['USER', 'STAFF', 'OFFICE', 'ADMIN', 'SUPER_ADMIN'] } },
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
    const [rawUsers, attendances, leaves, exemptDaysOff] = await Promise.all([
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
          hideAttendanceMode: true,
        role: true,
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

    const rawUserMap = new Map(rawUsers.map(r => [r.id, r]));
    const users = sanitizeUsersForViewer(rawUsers);
    const shiftByUser = await resolveForUsers(prisma, authUser.organizationId, rawUsers);

    for (const u of users) {
      userStatsMap.set(u.id, {
        userId: u.id,
        fullName: u.fullName || u.username,
        employeeCode: (u.employeeCode || u.username).toUpperCase(),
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
      const rawUser = rawUserMap.get(u.id);
      const stats = userStatsMap.get(u.id)!;
      const shift = shiftByUser.get(u.id);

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
        const isExempt = (rawUser?.attendanceMode || u.attendanceMode) === 'EXEMPT';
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
          const dayOffCheck = isExemptScheduledDayOff(dStr, userDeclaredDays, automaticExemptSeed(rawUser));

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
        const isSunday = shift ? !isShiftDay(shift, dStr) : dayOfWeek === 0; // "not a working day of the plan"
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
          now,
          shift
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

