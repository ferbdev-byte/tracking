import { Request, Response } from 'express';
import { prisma } from '../db';
import { LocationPayload } from '@tracking/shared-types';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { locationBatchSchema, locationItemSchema } from '../utils/validation';
import { isPointInGeofence } from '../utils/geo';
import { geofenceAlertsOn } from '../utils/orgSettings';
import { hoursPolicy } from '../utils/shiftPrivacy';
import { canTrackLiveAt } from '../utils/liveTrackingPrivacy';
import { closeExpiredShift } from '../utils/shiftExpiry';
import { readGpsPrivacyEvents, isPausedAt, withGpsWrite } from '../services/DeveloperGpsPrivacy';
import { parseUploadNetwork, saveUploadNetwork } from '../utils/uploadNetwork';

export const processLocationBatch = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // 1. Zod Validation & Batch Limit Check
  const validationResult = locationBatchSchema.safeParse(req.body);
  let locations = validationResult.success ? validationResult.data.locations : [];
  const rejectedEventIds: string[] = [];
  if (!validationResult.success) {
    // The phone quarantines every point of a batch answered with 400, so one bad point (phone clock wrong, negative
    // speed) must not sink the good ones sent with it: keep the valid points, drop and name the others.
    const raw: any[] = Array.isArray(req.body?.locations) && req.body.locations.length <= 100 ? req.body.locations : [];
    const parsed = raw.map(item => locationItemSchema.safeParse(item));
    locations = parsed.flatMap(item => (item.success ? [item.data] : []));
    if (locations.length === 0) {
      return res.status(400).json({
        error: 'Invalid input data',
        details: validationResult.error.errors
      });
    }
    raw.forEach((item, i) => { if (!parsed[i].success && typeof item?.eventId === 'string') rejectedEventIds.push(item.eventId); });
    const reasons = [...new Set(validationResult.error.errors.map(e => e.message))].join('; ');
    console.warn(`[Location] Dropped ${raw.length - locations.length} invalid point(s) of ${raw.length} for user ${authUser.id}: ${reasons}`);
  }

  const hasMismatch = locations.some(loc => loc.userId !== authUser.id);
  if (hasMismatch) {
    return res.status(403).json({ error: 'Forbidden: userId mismatch' });
  }

  try {
    // 2. PRIVACY ENFORCEMENT: Check attendance intervals
    // Optimize query by finding the min and max deviceTime in the batch
    const timestamps = locations.map(l => new Date(l.deviceTime).getTime());
    const minTime = new Date(Math.min(...timestamps));
    const maxTime = new Date(Math.max(...timestamps));

    const LOCATION_TIME_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes tolerance
    const maxAgeHours = parseInt(process.env.LOCATION_MAX_AGE_HOURS || '36', 10);
    const LOCATION_MAX_AGE_MS = (isNaN(maxAgeHours) ? 36 : maxAgeHours) * 60 * 60 * 1000;

    // Privacy events, shifts and geofences are independent reads: one round trip together instead of three in a row.
    const [gpsPrivacy, relevantAttendances, geofenceRead] = await Promise.all([
      readGpsPrivacyEvents(authUser.organizationId, authUser.id),
      prisma.attendance.findMany({
      where: {
        userId: authUser.id,
        startTime: { lte: new Date(maxTime.getTime() + LOCATION_TIME_TOLERANCE_MS) },
        OR: [
          { endTime: null },
          { endTime: { gte: new Date(minTime.getTime() - LOCATION_MAX_AGE_MS) } }
        ]
      },
      include: {
        breaks: true,
      }
    }),
      // Geofence trouble never blocks storing GPS (same as before): failures are kept and only skip the violation check.
      (async () => prisma.geofence.findMany({ where: { organizationId: authUser.organizationId, isActive: true } }))()
        .then(geofences => ({ geofences, error: null as unknown }), error => ({ geofences: [] as any[], error: error as unknown })),
    ]);

    // Quét và đóng các ca mở đã quá mốc hết hạn (17:30 ca thường hoặc 22:00 tăng ca)
    const now = new Date();
    await Promise.all(relevantAttendances.filter(att => att.endTime === null).map(att => closeExpiredShift(att, now)));

    const intentionallySkippedEventIds: string[] = [...rejectedEventIds]; // acknowledged: the phone must not resend them
    const validLocations: typeof locations = [];
    let retryablePointsCount = 0;

    // Một quy tắc dùng chung cho lưu điểm và hiển thị trực tiếp (canTrackLiveAt): ca/ tăng ca tới 22:00/ cờ không cần ca.
    const liveSubject = { allowTrackingWithoutShift: authUser.allowTrackingWithoutShift, shifts: relevantAttendances, gpsPrivacy };

    // Duyệt và thẩm định theo deviceTime của TỪNG điểm
    for (const loc of locations) {
      // 1. Toạ độ (0,0) -> bỏ qua an toàn
      if (Math.abs(loc.latitude) < 1e-6 && Math.abs(loc.longitude) < 1e-6) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        continue;
      }

      const locDate = new Date(loc.deviceTime);
      const locTime = locDate.getTime();
      if (canTrackLiveAt(liveSubject, locDate)) {
        validLocations.push(loc);
        continue;
      }

      // 2. Điểm không được theo dõi. Bỏ hẳn (báo accepted để mobile xóa queue, không lưu) khi:
      //    ngoài giờ/nghỉ trưa (trừ tăng ca đã được nhận ở trên), developer tạm dừng GPS, trong khoảng tạm rời ca,
      //    quá LOCATION_MAX_AGE_HOURS, hoặc ngoài cửa sổ của một ca ĐÃ ĐÓNG cùng ngày.
      const policy = hoursPolicy(loc.deviceTime, relevantAttendances); // B116: an assigned shift's own hours, else the fixed day
      const devPaused = gpsPrivacy.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(gpsPrivacy, locTime);
      const isInsideBreak = relevantAttendances.some(att => att.breaks?.some(brk => locTime >= brk.startTime.getTime() && locTime <= (brk.endTime ?? now).getTime()));
      const isTooOld = locTime < (now.getTime() - LOCATION_MAX_AGE_MS);
      const isOutOfClosedShift = relevantAttendances.some(att => {
        if (att.endTime === null) return false;
        // Cùng ngày theo UTC+7
        const sameDay = Math.floor((locTime + 25200000) / 86400000) === Math.floor((att.startTime.getTime() + 25200000) / 86400000);
        return sameDay && (locTime < att.startTime.getTime() - LOCATION_TIME_TOLERANCE_MS || locTime > att.endTime.getTime() + LOCATION_TIME_TOLERANCE_MS);
      });
      if (policy !== 'ALLOWED' || devPaused || isInsideBreak || isTooOld || isOutOfClosedShift) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
      } else {
        // Trong giờ làm nhưng chưa có ca nào của user (ca chưa được tạo/đồng bộ): KHÔNG đưa vào accepted, giữ để retry
        retryablePointsCount++;
      }
    }

    if (validLocations.length === 0) {
      if (retryablePointsCount > 0) {
        console.warn(`[Tracking Privacy] No active shift for ${retryablePointsCount} locations for user ${authUser.id}. Retaining for retry.`);
        return res.status(409).json({
          success: false,
          error: 'NO_ACTIVE_SHIFT',
          message: 'No active attendance shift found for user',
          retryable: true,
          acceptedEventIds: intentionallySkippedEventIds,
          rejectedEventIds,
        });
      }

      console.warn(`[Tracking Privacy] No valid locations to insert for user ${authUser.id} (All ${locations.length} locations outside closed shifts or during breaks)`);
      return res.status(200).json({
        success: true,
        count: 0,
        acceptedEventIds: intentionallySkippedEventIds,
        rejectedEventIds,
      });
    }

    const data = validLocations.map(loc => ({
      eventId: loc.eventId || null,
      userId: loc.userId, // Validated to be authUserId
      organizationId: authUser.organizationId,
      taskId: loc.taskId || null,
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy || null,
      speed: loc.speed || null,
      heading: loc.heading || null,
      deviceTime: new Date(loc.deviceTime),
    }));

    // [NEW] GEOFENCE VIOLATION CHECK
    try {
      if (geofenceRead.error) throw geofenceRead.error;
      const { geofences } = geofenceRead;

      if (geofences.length > 0) {
        // If they have active geofences, we check if the LATEST point is inside ANY of them
        // In a strict implementation, we'd check every point, but checking the latest is enough for realtime alert
        const latestPoint = validLocations[validLocations.length - 1];
        // Polygon and circle places both count as "inside".
        const isInsideAny = geofences.some(fence => isPointInGeofence(latestPoint.latitude, latestPoint.longitude, fence));

        // "Bật cảnh báo Geofence" in Cài đặt hệ thống (read only when there is something to report).
        if (!isInsideAny && await geofenceAlertsOn(authUser.organizationId)) {
          // Trigger violation alert via Socket!
          socketService.emitToAuthorizedScope(
            'geofence_violation',
            {
              userId: authUser.id,
              userName: 'Nhân viên',
              latitude: latestPoint.latitude,
              longitude: latestPoint.longitude,
              timestamp: new Date().toISOString()
            },
            authUser.organizationId,
            undefined, // Don't send just to user, send to managers!
            authUser.departmentId,
            authUser.teamId
          );
        }
      }
    } catch (gfErr) {
      console.error('[Geofence] Error checking violation:', gfErr);
    }

    // 3. Database Insertion (Duplicate events ignored)
    await withGpsWrite(authUser.organizationId, [authUser.id], async (tx, blocked) => {
      // B251: a phone could queue the same fix 2-3 times under new eventIds; keep one row per user + deviceTime + coordinates.
      // withGpsWrite holds this user's row lock, so two batches cannot both pass the check.
      const fix = (p: { deviceTime: Date; latitude: number; longitude: number }) => `${p.deviceTime.getTime()}|${p.latitude}|${p.longitude}`;
      const seen = new Set((await tx.location.findMany({
        where: { userId: authUser.id, organizationId: authUser.organizationId, deviceTime: { in: data.map(point => point.deviceTime) } },
        select: { deviceTime: true, latitude: true, longitude: true },
      })).map(fix));
      const kept = data.filter(point => {
        if (blocked(point.userId, point.deviceTime) || seen.has(fix(point))) return false;
        seen.add(fix(point));
        return true;
      });
      await tx.location.createMany({ data: kept, skipDuplicates: true });
    });
    console.log(`[API Server] Inserted ${data.length} locations for user ${authUser.id}`);

    // 4. Determine latest point for real-time dashboard updates
    const sortedData = [...data].sort((a, b) => a.deviceTime.getTime() - b.deviceTime.getTime());
    const latestLoc = sortedData[sortedData.length - 1];

    // Emit the latest location for the dashboard (current GPS)
    const serverReceivedAt = new Date().toISOString();
    socketService.emitToAuthorizedScope(
      'user_location_update',
      {
        ...latestLoc,
        serverReceivedAt
      },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId,
      liveSubject
    );

    // Emit the entire batch for the detailed history view (historical GPS)
    socketService.emitToAuthorizedScope(
      'user_locations_batch',
      { userId: authUser.id, locations: data },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId,
      liveSubject
    );

    // B239: tells the phone an admin is watching, for apps whose socket is not connected (task running with the app closed).
    const liveViewerMs = socketService.liveViewerMs(authUser.organizationId, authUser.id);
    res.status(201).json({
      success: true,
      count: data.length,
      ...(liveViewerMs > 0 ? { liveViewerMs } : {}),
      acceptedEventIds: [...data.map((d) => d.eventId).filter(Boolean), ...intentionallySkippedEventIds],
      rejectedEventIds,
    });

    // B250: remember which network this batch came on. After the answer, never throws, never fails the batch.
    const uploadNetwork = parseUploadNetwork(req.body?.network);
    if (uploadNetwork) void saveUploadNetwork(authUser.organizationId, authUser.id, uploadNetwork, data.map(d => d.deviceTime));
  } catch (error) {
    console.error('Error processing location batch:', error);
    res.status(500).json({ error: 'Failed to process locations' });
  }
};
