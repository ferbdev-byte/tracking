import { Request, Response } from 'express';
import { prisma } from '../db';
import { socketService } from '../services/SocketService';
import { checkinSingleSchema, checkinBatchSchema } from '../utils/validation';
import { AuthorizationService } from '../services/AuthorizationService';
import { AuthorizedRequest } from '../middleware/authorization';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { canTrackShiftAt } from '../utils/shiftPrivacy';
import { uploadCheckinPhotoBuffer, getSignedUrl, deleteStorageObject, describeError } from '../utils/storage';
import { rejectGpsPoint, readGpsPrivacyEvents, isPausedAt, withGpsWrite } from '../services/DeveloperGpsPrivacy';
import crypto from 'crypto';
import path from 'path';

const authService = new AuthorizationService();

export const processCheckin = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }


  const validationResult = checkinSingleSchema.safeParse(req.body);
  if (!validationResult.success) {
    console.error(`[CHECKIN VALIDATION FAILED] reason=schema_invalid, status=400, details=${JSON.stringify(validationResult.error.errors)}`);
    return res.status(400).json({
      error: 'Invalid input data',
      details: validationResult.error.errors
    });
  }

  const { eventId, userId, latitude, longitude, accuracy, deviceTime, type } = validationResult.data;

  if (getTrackingPolicy(deviceTime) !== 'ALLOWED') {
    return res.status(403).json({ error: 'Ngoài giờ check-in' });
  }

  // Authorization Check
  try {
    const canCreate = await authService.canAccessResource(authUser, 'checkin.create', 'User', userId);
    if (!canCreate) {
      console.error(`[CHECKIN VALIDATION FAILED] reason=rbac_forbidden, status=403`);
      return res.status(403).json({ error: 'Forbidden: Cannot create check-in for this user' });
    }
  } catch (error) {
    console.error(`[CHECKIN VALIDATION FAILED] reason=rbac_error, status=500`);
    return res.status(500).json({ error: 'Internal server error during authorization' });
  }

  try {
    if (await rejectGpsPoint(authUser.organizationId, userId, new Date(deviceTime).getTime())) return res.status(403).json({ error: 'GPS_PRIVACY_PAUSED' });
  } catch { return res.status(503).json({ error: 'GPS privacy state unavailable' }); }
  let imageUrl = null;
  let objectKey = null;

  if (req.file) {
    const file = req.file;
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();

    if (!allowedMimeTypes.includes(file.mimetype) || !allowedExtensions.includes(ext)) {
      console.error(`[CHECKIN VALIDATION FAILED] reason=invalid_file_type, status=400`);
      return res.status(400).json({ error: 'Invalid file type. Only JPEG, PNG, and WebP are allowed.' });
    }

    if (file.size > 5 * 1024 * 1024) {
      console.error(`[CHECKIN VALIDATION FAILED] reason=file_too_large, status=400`);
      return res.status(400).json({ error: 'File size exceeds 5MB limit.' });
    }

    const uuid = crypto.randomUUID();
    objectKey = `${authUser.organizationId}/checkins/${userId}/${uuid}${ext}`;

    try {
      await uploadCheckinPhotoBuffer(file.buffer, objectKey, file.mimetype);
      imageUrl = objectKey;
    } catch (uploadError) {
      console.error('Failed to upload check-in photo:', uploadError);
      return res.status(500).json({ error: 'Failed to upload photo.' });
    }
  }

  try {
    if (eventId) {
      const existing = await prisma.checkin.findUnique({
        where: { eventId }
      });

      if (existing) {
        if (objectKey) {
          // Checkin already existed from a previous request, clean up the duplicate upload
          try {
            await deleteStorageObject('checkins', objectKey);
          } catch (e) { }
        }
        return res.status(200).json({ success: true, checkin: existing });
      }
    }

    // GATING: Ensure user has active attendance at the time of checkin unless it's OVERTIME
    let activeAttendance = null;
    if (type !== 'OVERTIME') {
      activeAttendance = await prisma.attendance.findFirst({
        where: {
          userId,
          startTime: { lte: new Date(deviceTime) },
          OR: [
            { endTime: null },
            { endTime: { gte: new Date(deviceTime) } }
          ]
        },
        include: { breaks: true },
      });

      if (!activeAttendance || !canTrackShiftAt(activeAttendance, deviceTime)) {
        if (objectKey) {
          try {
            await deleteStorageObject('checkins', objectKey);
          } catch (e) { }
        }
        console.error(`[CHECKIN VALIDATION FAILED] reason=no_active_shift, status=403, deviceTime=${deviceTime}`);
        return res.status(403).json({ error: 'Cannot check-in outside of an active shift' });
      }
    }

    // [PHASE 4: FACE RECOGNITION (Mock Integration)]
    // In a real scenario, this would compare `imageUrl` with `authUser.referenceImage` using face-api.js or AWS Rekognition.
    let faceMatchScore: number | null = null;
    let faceMatchStatus: string | null = null;

    const checkin = await withGpsWrite(authUser.organizationId, [userId], async (tx, blocked) => {
      if (blocked(userId, new Date(deviceTime))) throw new Error('GPS_PRIVACY_PAUSED');
      return tx.checkin.create({
      data: {
        eventId: eventId || null,
        userId,
        organizationId: authUser.organizationId,
        type: type || 'REGULAR',
        latitude: (type === 'OVERTIME' || (latitude === 0 && longitude === 0)) ? null : (latitude ?? null),
        longitude: (type === 'OVERTIME' || (latitude === 0 && longitude === 0)) ? null : (longitude ?? null),
        accuracy: (type === 'OVERTIME' || (latitude === 0 && longitude === 0)) ? null : (accuracy || null),
        deviceTime: new Date(deviceTime),
        imageUrl,
        faceMatchScore,
        faceMatchStatus
      },
      include: { user: { select: { fullName: true, username: true, departmentId: true, teamId: true } } }
      });
    });

    console.log(`[CHECKIN SUCCESS] recordId=${checkin.id}`);

    socketService.emitToAuthorizedScope(
      'new_checkin',
      checkin,
      authUser.organizationId,
      checkin.userId,
      checkin.user.departmentId,
      checkin.user.teamId
    );

    socketService.emitToAuthorizedScope(
      'new_activity',
      {
        id: checkin.id,
        userId: checkin.userId,
        userName: checkin.user.fullName || checkin.user.username,
        type: 'CHECK_IN',
        latitude: checkin.latitude,
        longitude: checkin.longitude,
        accuracy: checkin.accuracy,
        timestamp: checkin.deviceTime,
        hasPhoto: !!checkin.imageUrl,
        faceMatchStatus: checkin.faceMatchStatus,
        faceMatchScore: checkin.faceMatchScore
      },
      authUser.organizationId,
      checkin.userId,
      checkin.user.teamId
    );

    socketService.emitToAuthorizedScope(
      'user_location_update',
      {
        userId: checkin.userId,
        latitude: checkin.latitude,
        longitude: checkin.longitude,
        accuracy: checkin.accuracy,
        deviceTime: checkin.deviceTime,
        eventId: checkin.eventId
      },
      authUser.organizationId,
      checkin.userId,
      checkin.user.departmentId,
      checkin.user.teamId
    );

    res.status(201).json({ success: true, checkin });
  } catch (error) {
    console.error('Error processing checkin:', error);
    if (objectKey) {
      try {
        await deleteStorageObject('checkins', objectKey);
      } catch (cleanupError) {
        console.error(`Orphan object cleanup failed for key: ${objectKey}`, cleanupError);
      }
    }
    res.status(500).json({ error: 'Failed to process checkin' });
  }
};

export const processCheckinBatch = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const validationResult = checkinBatchSchema.safeParse(req.body);
  if (!validationResult.success) {
    return res.status(400).json({
      error: 'Invalid input data',
      details: validationResult.error.errors
    });
  }

  const { checkins } = validationResult.data;

  // Authorization Check per record
  try {
    for (const chk of checkins) {
      const canCreate = await authService.canAccessResource(authUser, 'checkin.create', 'User', chk.userId);
      if (!canCreate) {
        return res.status(403).json({ error: `Forbidden: Cannot create check-in for user ${chk.userId}` });
      }
    }
  } catch (error) {
    return res.status(500).json({ error: 'Internal server error during authorization' });
  }

  try {
    const userIds = [...new Set(checkins.map(c => c.userId))];

    const attendances = await prisma.attendance.findMany({
      where: { userId: { in: userIds } }, include: { breaks: true }
    });

    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, username: true, departmentId: true, teamId: true }
    });
    const userMap = new Map<string, any>(users.map(u => [u.id, u]));

    const privacy = new Map(await Promise.all(userIds.map(async id => [id, await readGpsPrivacyEvents(authUser.organizationId, id)] as const)));
    const intentionallySkippedEventIds: string[] = [];
    const timeFilteredCheckins = checkins.filter(chk => {
      if (getTrackingPolicy(chk.deviceTime) !== 'ALLOWED' || privacy.get(chk.userId)?.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(privacy.get(chk.userId) || [], new Date(chk.deviceTime).getTime())) {
        if (chk.eventId) intentionallySkippedEventIds.push(chk.eventId);
        return false;
      }
      return true;
    });

    if (timeFilteredCheckins.length === 0) {
      return res.status(201).json({
        success: true,
        count: 0,
        acceptedEventIds: intentionallySkippedEventIds,
      });
    }

    const validCheckins = timeFilteredCheckins.filter(chk => {
      const chkTime = new Date(chk.deviceTime).getTime();
      const userAttendances = attendances.filter(a => a.userId === chk.userId);
      return userAttendances.some(att => {
        if (!canTrackShiftAt(att, chk.deviceTime)) return false;
        const startTime = new Date(att.startTime).getTime();
        const endTime = att.endTime ? new Date(att.endTime).getTime() : Infinity;
        return chkTime >= startTime && chkTime <= endTime;
      });
    });

    if (validCheckins.length === 0) {
      return res.status(403).json({ error: 'No check-ins within an active shift' });
    }

    const data = validCheckins.map(chk => ({
      eventId: chk.eventId || null,
      userId: chk.userId,
      organizationId: authUser.organizationId,
      latitude: chk.latitude,
      longitude: chk.longitude,
      accuracy: chk.accuracy || null,
      deviceTime: new Date(chk.deviceTime),
    }));

    await withGpsWrite(authUser.organizationId, userIds, async (tx, blocked) => {
      const kept = data.filter(point => !blocked(point.userId, point.deviceTime));
      await tx.checkin.createMany({ data: kept, skipDuplicates: true });
    });

    data.forEach(chk => {
      const user = userMap.get(chk.userId);
      socketService.emitToAuthorizedScope(
        'new_checkin',
        chk,
        authUser.organizationId,
        chk.userId,
        user?.departmentId,
        user?.teamId
      );
      if (user) {
        socketService.emitToAuthorizedScope(
          'new_activity',
          {
            id: chk.eventId || Date.now().toString() + Math.random(),
            userId: chk.userId,
            userName: user.fullName || user.username,
            type: 'CHECK_IN',
            latitude: chk.latitude,
            longitude: chk.longitude,
            accuracy: chk.accuracy,
            timestamp: chk.deviceTime,
            hasPhoto: false
          },
          authUser.organizationId,
          chk.userId,
          user.departmentId,
          user.teamId
        );
      }
    });

    res.status(201).json({ 
      success: true, 
      count: data.length,
      acceptedEventIds: [...data.map(d => d.eventId).filter(Boolean), ...intentionallySkippedEventIds] 
    });
  } catch (error) {
    console.error('Error processing checkin batch:', error);
    res.status(500).json({ error: 'Failed to process checkins' });
  }
};

export const getCheckinUrl = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { checkinId } = req.params;

  try {
    const checkin = await prisma.checkin.findUnique({
      where: { id: checkinId }
    });

    if (!checkin) {
      return res.status(404).json({ error: 'Check-in not found' });
    }

    if (checkin.organizationId !== authUser.organizationId) {
      return res.status(403).json({ error: 'Forbidden: Cross-organization access denied' });
    }

    const canView = await authService.canAccessResource(authUser, 'tracking.history', 'User', checkin.userId);
    // Allow if user is viewing their own checkin or has tracking.history permission
    if (!canView && authUser.id !== checkin.userId) {
      return res.status(403).json({ error: 'Forbidden: Cannot access this check-in' });
    }

    if (!checkin.imageUrl) {
      return res.status(404).json({ error: 'Check-in does not have a photo' });
    }

    if (checkin.imageUrl.startsWith('/uploads')) {
      const match = checkin.imageUrl.match(/\/uploads\/([^/]+)\/(.*)/);
      if (match) {
        return res.status(200).json({ success: true, url: `/api/v1/files/local/${match[1]}/${match[2]}` });
      }
      return res.status(404).json({ error: 'Legacy or invalid image URLs are not accessible via this endpoint' });
    }

    if (checkin.imageUrl.includes('..')) {
      return res.status(400).json({ error: 'Invalid image URL' });
    }

    const url = await getSignedUrl('checkins', checkin.imageUrl, 60);
    return res.status(200).json({ success: true, url });

  } catch (error) {
    console.error('[checkins] Error generating check-in url:', describeError(error));
    res.status(500).json({ error: 'Failed to generate check-in URL' });
  }
};

export const serveLocalFile = async (req: Request, res: Response) => {
  const { bucket } = req.params;
  const objectKey = req.params[0];

  if (process.env.TEST_MODE_MOCK_STORAGE !== 'true') {
    return res.status(404).json({ error: 'Local file serving is disabled' });
  }

  if (!bucket || !objectKey || objectKey.includes('..')) {
    return res.status(400).json({ error: 'Invalid file path' });
  }

  const targetPath = path.join(__dirname, '../../uploads', bucket, objectKey);

  const uploadsDir = path.resolve(__dirname, '../../uploads');
  const resolvedTarget = path.resolve(targetPath);

  if (!resolvedTarget.startsWith(uploadsDir)) {
    return res.status(400).json({ error: 'Invalid file path' });
  }

  res.sendFile(resolvedTarget, (err) => {
    if (err) {
      if (!res.headersSent) {
        res.status(404).json({ error: 'File not found' });
      }
    }
  });
};
