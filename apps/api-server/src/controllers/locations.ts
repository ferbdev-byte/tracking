import { Request, Response } from 'express';
import { prisma } from '../db';
import { LocationPayload } from '@tracking/shared-types';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { locationBatchSchema } from '../utils/validation';
import { isPointInPolygon } from '../utils/geo';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { canTrackShiftAt } from '../utils/shiftPrivacy';
import { closeExpiredShift, getShiftAutoEndCutoff } from '../utils/shiftExpiry';
import { readGpsPrivacyEvents, isPausedAt, withGpsWrite } from '../services/DeveloperGpsPrivacy';

export const processLocationBatch = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // 1. Zod Validation & Batch Limit Check
  const validationResult = locationBatchSchema.safeParse(req.body);
  if (!validationResult.success) {
    return res.status(400).json({
      error: 'Invalid input data',
      details: validationResult.error.errors
    });
  }

  const { locations } = validationResult.data;

  const hasMismatch = locations.some(loc => loc.userId !== authUser.id);
  if (hasMismatch) {
    return res.status(403).json({ error: 'Forbidden: userId mismatch' });
  }

  try {
    const gpsPrivacy = await readGpsPrivacyEvents(authUser.organizationId, authUser.id);
    // 2. PRIVACY ENFORCEMENT: Check attendance intervals
    // Optimize query by finding the min and max deviceTime in the batch
    const timestamps = locations.map(l => new Date(l.deviceTime).getTime());
    const minTime = new Date(Math.min(...timestamps));
    const maxTime = new Date(Math.max(...timestamps));

    const LOCATION_TIME_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes tolerance
    const maxAgeHours = parseInt(process.env.LOCATION_MAX_AGE_HOURS || '36', 10);
    const LOCATION_MAX_AGE_MS = (isNaN(maxAgeHours) ? 36 : maxAgeHours) * 60 * 60 * 1000;

    const relevantAttendances = await prisma.attendance.findMany({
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
    });

    // Quét và đóng các ca mở đã quá mốc hết hạn (17:30 ca thường hoặc 22:00 tăng ca)
    const now = new Date();
    for (const att of relevantAttendances) {
      if (att.endTime === null) {
        await closeExpiredShift(att, now);
      }
    }

    const intentionallySkippedEventIds: string[] = [];
    const validLocations: typeof locations = [];
    let retryablePointsCount = 0;

    // Duyệt và thẩm định theo deviceTime của TỪNG điểm
    for (const loc of locations) {
      // 1. Toạ độ (0,0) -> bỏ qua an toàn
      if (Math.abs(loc.latitude) < 1e-6 && Math.abs(loc.longitude) < 1e-6) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        continue;
      }

      const locDate = new Date(loc.deviceTime);
      const locTime = locDate.getTime();
      if (getTrackingPolicy(loc.deviceTime) !== 'ALLOWED' || gpsPrivacy.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(gpsPrivacy, locTime)) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        continue;
      }

      // 2. Điểm nằm trong một AttendanceBreak thì bỏ (báo accepted để mobile xóa queue, không lưu)
      let isInsideBreak = false;
      for (const att of relevantAttendances) {
        if (att.breaks && att.breaks.length > 0) {
          for (const brk of att.breaks) {
            const breakStart = new Date(brk.startTime).getTime();
            const breakEnd = brk.endTime ? new Date(brk.endTime).getTime() : now.getTime();
            if (locTime >= breakStart && locTime <= breakEnd) {
              isInsideBreak = true;
              break;
            }
          }
        }
        if (isInsideBreak) break;
      }

      if (isInsideBreak) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        continue;
      }

      // 3. Kiểm tra tính hợp lệ của điểm theo ca
      let isValid = false;

      // 3a. User có quyền tracking không cần ca và trong giờ cho phép
      {
        // 3b. Kiểm tra xem điểm có thuộc ca nào không
        for (const att of relevantAttendances) {
          if (!canTrackShiftAt(att, locDate)) continue;
          const shiftStart = att.startTime.getTime() - LOCATION_TIME_TOLERANCE_MS;
          const shiftEnd = att.endTime
            ? att.endTime.getTime() + LOCATION_TIME_TOLERANCE_MS
            : Infinity;

          // Điểm ngoài break và trong cửa sổ ca (giữ quy tắc start-5ph..end+5ph) thì nhận, kể cả khi ca đã ENDED
          if (locTime >= shiftStart && locTime <= shiftEnd) {
            const cutoff1730 = getShiftAutoEndCutoff(att.startTime).getTime();

            // Điểm sau 17:30 chỉ nhận nếu nằm trong [overtimeStart, endTime+5ph]
            if (locTime > cutoff1730) {
              if (att.overtimeStart) {
                const otStart = att.overtimeStart.getTime() - LOCATION_TIME_TOLERANCE_MS;
                if (locTime >= otStart) {
                  isValid = true;
                  break;
                }
              }
            } else {
              // Điểm <= 17:30 và nằm trong [shiftStart, shiftEnd]:
              // Nhận điểm trong dung sai ca (kể cả 07:55-08:00), chỉ loại trừ khoảng nghỉ trưa (11:30-13:00)
              const policy = getTrackingPolicy(loc.deviceTime);
              if (policy !== 'LUNCH_BREAK') {
                isValid = true;
                break;
              }
            }
          }
        }
      }

      if (isValid) {
        validLocations.push(loc);
      } else {
        // Điểm cũ hơn LOCATION_MAX_AGE_HOURS (36h) mà không thuộc ca nào: báo accepted và bỏ, không trả 409
        const isTooOld = locTime < (now.getTime() - LOCATION_MAX_AGE_MS);
        if (isTooOld) {
          if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        } else {
          // Điểm không hợp lệ: Chỉ điểm trong break hoặc ngoài cửa sổ của một ca ĐÃ ĐÓNG mới được báo accepted
          let isOutOfClosedShift = false;
          for (const att of relevantAttendances) {
            if (att.endTime !== null) {
              const shiftStart = att.startTime.getTime() - LOCATION_TIME_TOLERANCE_MS;
              const shiftEnd = att.endTime.getTime() + LOCATION_TIME_TOLERANCE_MS;
              // Cùng ngày theo UTC+7
              const t1 = locTime + 7 * 3600 * 1000;
              const t2 = att.startTime.getTime() + 7 * 3600 * 1000;
              const sameDay = Math.floor(t1 / 86400000) === Math.floor(t2 / 86400000);
              if (sameDay) {
                if (locTime < shiftStart || locTime > shiftEnd) {
                  isOutOfClosedShift = true;
                  break;
                }
                // Hoặc rơi vào khoảng giữa ca đã đóng nhưng bị policy từ chối (nghỉ trưa 11:30-13:00)
                const policy = getTrackingPolicy(loc.deviceTime);
                if (policy !== 'ALLOWED') {
                  isOutOfClosedShift = true;
                  break;
                }
              }
            }
          }

          if (isOutOfClosedShift) {
            // Điểm ngoài ca của một ca ĐÃ ĐÓNG: vứt bỏ vĩnh viễn, báo accepted để client xóa queue
            if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
          } else {
            // Không có ca nào của user hoặc ca chưa được tạo: KHÔNG đưa vào accepted, giữ để retry
            retryablePointsCount++;
          }
        }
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
        });
      }

      console.warn(`[Tracking Privacy] No valid locations to insert for user ${authUser.id} (All ${locations.length} locations outside closed shifts or during breaks)`);
      return res.status(200).json({
        success: true,
        count: 0,
        acceptedEventIds: intentionallySkippedEventIds,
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
      const geofences = await prisma.geofence.findMany({
        where: { organizationId: authUser.organizationId, isActive: true }
      });

      if (geofences.length > 0) {
        // If they have active geofences, we check if the LATEST point is inside ANY of them
        // In a strict implementation, we'd check every point, but checking the latest is enough for realtime alert
        const latestPoint = validLocations[validLocations.length - 1];
        let isInsideAny = false;

        for (const fence of geofences) {
          if (fence.polygon) {
            const coords = (fence.polygon as any).coordinates?.[0]; // [[lng, lat]]
            if (coords && isPointInPolygon(latestPoint.latitude, latestPoint.longitude, coords)) {
              isInsideAny = true;
              break;
            }
          }
        }

        if (!isInsideAny) {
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
      const kept = data.filter(point => !blocked(point.userId, point.deviceTime));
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
      authUser.teamId
    );

    // Emit the entire batch for the detailed history view (historical GPS)
    socketService.emitToAuthorizedScope(
      'user_locations_batch',
      { userId: authUser.id, locations: data },
      authUser.organizationId,
      authUser.id,
      authUser.departmentId,
      authUser.teamId
    );

    res.status(201).json({
      success: true,
      count: data.length,
      acceptedEventIds: [...data.map((d) => d.eventId).filter(Boolean), ...intentionallySkippedEventIds],
    });
  } catch (error) {
    console.error('Error processing location batch:', error);
    res.status(500).json({ error: 'Failed to process locations' });
  }
};
