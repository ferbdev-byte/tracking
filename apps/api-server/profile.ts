import { PrismaClient } from '@prisma/client';
import { getDayBoundsGMT7, getTodayDateStringGMT7 } from './src/utils/timezone';
import { calculateEmployeeStatus, calculateDetailedTrackingStatus } from '@tracking/shared-types';

const prisma = new PrismaClient();

async function profile() {
  const adminA = await prisma.user.findUnique({ where: { username: 'adminA' } });
  
  console.log("=== Profiling getEmployees ===");
  const t0 = performance.now();
  
  const today = getTodayDateStringGMT7();
  const { start, end } = getDayBoundsGMT7(today);
  
  const t1 = performance.now();
  const employees = await prisma.user.findMany({
    where: { role: { in: ['USER', 'STAFF'] } },
    select: {
      id: true, username: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, role: true,
      rbacRole: { select: { id: true, name: true } },
      orgDepartment: { select: { id: true, name: true } },
      team: { select: { id: true, name: true } }
    }
  });
  const t2 = performance.now();
  const empIds = employees.map(emp => emp.id);

  const t3 = performance.now();
  const attendances = await prisma.attendance.findMany({
    where: {
      AND: [
        { OR: [{ startTime: { gte: start, lte: end } }, { endTime: null }] },
        { userId: { in: empIds } }
      ]
    },
    select: { id: true, userId: true, startTime: true, endTime: true, startLatitude: true, startLongitude: true, startAccuracy: true, endLatitude: true, endLongitude: true, endAccuracy: true },
    orderBy: { startTime: 'desc' }
  });
  const t4 = performance.now();

  const t5 = performance.now();
  const latestLocations = await prisma.location.findMany({
    where: {
      AND: [ { userId: { in: empIds } } ]
    },
    select: { userId: true, latitude: true, longitude: true, accuracy: true, speed: true, heading: true, deviceTime: true },
    distinct: ['userId'],
    orderBy: { deviceTime: 'desc' }
  });
  const t6 = performance.now();

  const t7 = performance.now();
  const checkinsToday = await prisma.checkin.findMany({
    where: {
      AND: [
        { deviceTime: { gte: start, lte: end } },
        { userId: { in: empIds } }
      ]
    },
    select: { id: true, userId: true, deviceTime: true },
    orderBy: { deviceTime: 'desc' }
  });
  const t8 = performance.now();

  const t9 = performance.now();
  // Build O(1) lookup maps
  const activeAttendanceMap = new Map();
  const latestAttendanceMap = new Map();
  for (const att of attendances) {
    if (!latestAttendanceMap.has(att.userId)) latestAttendanceMap.set(att.userId, att);
    if (!att.endTime && !activeAttendanceMap.has(att.userId)) activeAttendanceMap.set(att.userId, att);
  }

  const latestLocMap = new Map();
  for (const loc of latestLocations) {
    if (!latestLocMap.has(loc.userId)) latestLocMap.set(loc.userId, loc);
  }

  const checkinCountMap = new Map();
  const lastCheckinTimeMap = new Map();
  for (const chk of checkinsToday) {
    checkinCountMap.set(chk.userId, (checkinCountMap.get(chk.userId) || 0) + 1);
    if (!lastCheckinTimeMap.has(chk.userId)) lastCheckinTimeMap.set(chk.userId, chk.deviceTime);
  }

  const now = Date.now();
  const result = employees.map(emp => {
    const activeAttendance = activeAttendanceMap.get(emp.id) || latestAttendanceMap.get(emp.id);
    const latestLoc = latestLocMap.get(emp.id);
    const checkinCount = checkinCountMap.get(emp.id) || 0;
    const lastCheckinTime = lastCheckinTimeMap.get(emp.id) || null;

    const statusResult = calculateEmployeeStatus(
      now,
      latestLoc ? latestLoc.deviceTime.getTime() : null,
      activeAttendance ? activeAttendance.startTime.getTime() : null,
      activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null
    );

    const detailedTracking = calculateDetailedTrackingStatus(
      now,
      latestLoc ? latestLoc.deviceTime.getTime() : null,
      activeAttendance ? activeAttendance.startTime.getTime() : null,
      activeAttendance?.endTime ? activeAttendance.endTime.getTime() : null
    );
  });
  const t10 = performance.now();

  console.log(`getEmployees - users query: ${(t2 - t1).toFixed(2)} ms`);
  console.log(`getEmployees - attendances query: ${(t4 - t3).toFixed(2)} ms`);
  console.log(`getEmployees - latestLocations query: ${(t6 - t5).toFixed(2)} ms`);
  console.log(`getEmployees - checkins query: ${(t8 - t7).toFixed(2)} ms`);
  console.log(`getEmployees - JS processing loop: ${(t10 - t9).toFixed(2)} ms`);
  console.log(`getEmployees - Total Time: ${(t10 - t0).toFixed(2)} ms`);


  console.log("\n=== Profiling getDashboard ===");
  const dt0 = performance.now();
  
  const dt1 = performance.now();
  const users = await prisma.user.findMany({ 
    where: { role: 'USER' },
    select: { id: true }
  });
  const dt2 = performance.now();
  const userIds = users.map(u => u.id);

  const dt3 = performance.now();
  const attendancesToday = await prisma.attendance.findMany({
    where: {
      AND: [
        { startTime: { gte: start, lte: end } },
        { userId: { in: userIds } }
      ]
    },
    select: { id: true, userId: true, startTime: true, endTime: true },
    orderBy: { startTime: 'desc' }
  });
  const dt4 = performance.now();

  const dt5 = performance.now();
  const checkinsTodayCount = await prisma.checkin.count({
    where: {
      AND: [
        { deviceTime: { gte: start, lte: end } },
        { userId: { in: userIds } }
      ]
    }
  });
  const dt6 = performance.now();

  const dt7 = performance.now();
  const recentCheckins = await prisma.checkin.findMany({
    where: {
      AND: [
        { deviceTime: { gte: start, lte: end } },
        { userId: { in: userIds } }
      ]
    },
    orderBy: { deviceTime: 'desc' },
    take: 20,
    select: { id: true, userId: true, deviceTime: true, latitude: true, longitude: true, imageUrl: true, user: { select: { username: true, fullName: true } } }
  });
  const dt8 = performance.now();

  const dt9 = performance.now();
  const recentAttendances = await prisma.attendance.findMany({
    where: {
      AND: [
        { startTime: { gte: start, lte: end } },
        { userId: { in: userIds } }
      ]
    },
    orderBy: { startTime: 'desc' },
    take: 20,
    select: { id: true, userId: true, startTime: true, endTime: true, user: { select: { username: true, fullName: true } } }
  });
  const dt10 = performance.now();

  const dt11 = performance.now();
  const locations = await prisma.location.groupBy({
    by: ['userId'],
    _max: { deviceTime: true },
    where: {
      AND: [
        { userId: { in: userIds } }
      ]
    }
  });
  const dt12 = performance.now();

  const dt13 = performance.now();
  const locMap = new Map(locations.map(l => [l.userId, l._max.deviceTime]));
  const activeAttendanceMapDash = new Map();
  for (const att of attendancesToday) {
    if (!att.endTime && !activeAttendanceMapDash.has(att.userId)) {
      activeAttendanceMapDash.set(att.userId, att);
    }
  }

  users.forEach(u => {
    const uAttendance = activeAttendanceMapDash.get(u.id);
    const latestGps = locMap.get(u.id);
    const status = calculateEmployeeStatus(
      now,
      latestGps ? latestGps.getTime() : null,
      uAttendance ? uAttendance.startTime.getTime() : null,
      uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null
    );
    const detailed = calculateDetailedTrackingStatus(
      now,
      latestGps ? latestGps.getTime() : null,
      uAttendance ? uAttendance.startTime.getTime() : null,
      uAttendance && uAttendance.endTime ? uAttendance.endTime.getTime() : null
    );
  });
  const dt14 = performance.now();

  console.log(`getDashboard - users query: ${(dt2 - dt1).toFixed(2)} ms`);
  console.log(`getDashboard - attendances query: ${(dt4 - dt3).toFixed(2)} ms`);
  console.log(`getDashboard - checkin count query: ${(dt6 - dt5).toFixed(2)} ms`);
  console.log(`getDashboard - recent checkins query: ${(dt8 - dt7).toFixed(2)} ms`);
  console.log(`getDashboard - recent attendances query: ${(dt10 - dt9).toFixed(2)} ms`);
  console.log(`getDashboard - location groupBy query: ${(dt12 - dt11).toFixed(2)} ms`);
  console.log(`getDashboard - JS processing loop: ${(dt14 - dt13).toFixed(2)} ms`);
  console.log(`getDashboard - Total Time: ${(dt14 - dt0).toFixed(2)} ms`);
  
  const locCount = await prisma.location.count();
  const userCount = await prisma.user.count();
  const attCount = await prisma.attendance.count();
  const checkinCount = await prisma.checkin.count();
  
  console.log(`\n=== Entity Counts ===`);
  console.log(`Users: ${userCount}`);
  console.log(`Locations: ${locCount}`);
  console.log(`Attendances: ${attCount}`);
  console.log(`Checkins: ${checkinCount}`);

  process.exit(0);
}

profile().catch(console.error);
