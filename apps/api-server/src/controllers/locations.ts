import { Request, Response } from 'express';
import { prisma } from '../db';
import { LocationPayload } from '@tracking/shared-types';
import { socketService } from '../services/SocketService';
import { AuthorizedRequest } from '../middleware/authorization';
import { locationBatchSchema } from '../utils/validation';
import { isPointInPolygon } from '../utils/geo';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { closeExpiredShift } from '../utils/shiftExpiry';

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
    // 2. PRIVACY ENFORCEMENT: Check attendance intervals
    // Optimize query by finding the min and max deviceTime in the batch
    const timestamps = locations.map(l => new Date(l.deviceTime).getTime());
    const minTime = new Date(Math.min(...timestamps));
    const maxTime = new Date(Math.max(...timestamps));

    const LOCATION_TIME_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes tolerance

    const relevantAttendances = await prisma.attendance.findMany({
      where: {
        userId: authUser.id,
        startTime: { lte: new Date(maxTime.getTime() + LOCATION_TIME_TOLERANCE_MS) },
        OR: [
          { endTime: null },
          { endTime: { gte: new Date(minTime.getTime() - LOCATION_TIME_TOLERANCE_MS) } }
        ]
      }
    });

    // Quét và đóng các ca mở đã quá mốc 17:30 (giờ VN) ngày bắt đầu
    const now = new Date();
    for (const att of relevantAttendances) {
      if (att.endTime === null) {
        await closeExpiredShift(att, now);
      }
    }

    const intentionallySkippedEventIds: string[] = [];

    const timeFilteredLocations = locations.filter(loc => {
      if (Math.abs(loc.latitude) < 1e-6 && Math.abs(loc.longitude) < 1e-6) {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        return false;
      }
      if (getTrackingPolicy(loc.deviceTime) !== 'ALLOWED') {
        if (loc.eventId) intentionallySkippedEventIds.push(loc.eventId);
        return false;
      }
      return true;
    });

    if (timeFilteredLocations.length === 0) {
      console.warn(`[Tracking Privacy] Ignored GPS batch for user ${authUser.id} (All ${locations.length} locations out of policy or (0,0))`);
      return res.status(201).json({
        success: true,
        count: 0,
        acceptedEventIds: intentionallySkippedEventIds,
      });
    }

    const validLocations = [];
    for (const loc of timeFilteredLocations) {
      const locTime = new Date(loc.deviceTime).getTime();
      let isValid = false;

      // 1. Chỉ chấp nhận ngoài ca khi user có cờ allowTrackingWithoutShift = true VÀ nằm trong khung giờ cho phép
      if (authUser.allowTrackingWithoutShift && getTrackingPolicy(loc.deviceTime) === 'ALLOWED') {
        isValid = true;
      } else {
        // 2. Mọi trường hợp khác bắt buộc phải thuộc ca chấm công hợp lệ
        for (const att of relevantAttendances) {
          const startTime = att.startTime.getTime() - LOCATION_TIME_TOLERANCE_MS;
          const endTime = att.endTime ? att.endTime.getTime() + LOCATION_TIME_TOLERANCE_MS : Infinity;

          if (locTime >= startTime && locTime <= endTime) {
            isValid = true;
            break;
          }
        }
      }

      if (isValid) {
        validLocations.push(loc);
      }
    }

    if (validLocations.length === 0) {
      console.warn(`[Tracking Privacy] Rejected GPS batch for user ${authUser.id} (All ${timeFilteredLocations.length} locations outside attendance intervals)`);
      return res.status(403).json({ error: 'Locations not within any valid attendance session.' });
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
    await prisma.location.createMany({
      data,
      skipDuplicates: true
    });
    console.log(`[API Server] Inserted ${data.length} locations for user ${authUser.id}`);

    // 4. Determine latest point for real-time dashboard updates
    const sortedData = [...data].sort((a, b) => a.deviceTime.getTime() - b.deviceTime.getTime());
    const latestLoc = sortedData[sortedData.length - 1];
    console.log(`[API Server] Emitting user_location_update: lat=${latestLoc.latitude}, lng=${latestLoc.longitude}`);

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
