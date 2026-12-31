import { Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { AuthorizationService } from '../services/AuthorizationService';
import { uploadCheckinPhotoBuffer, getSignedUrl, deleteStorageObject } from '../utils/storage';
import { updateTaskStatusSchema, updateTaskPointStatusSchema, createTasksSchema, completeTaskSchema } from '../utils/validation';

// Loaded on first use (like services/accounting/notify.ts): expo-server-sdk is ESM and must not load with this module.
const sendPushNotification = (...args: Parameters<typeof import('../services/notification').sendPushNotification>) =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../services/notification').sendPushNotification(...args) as Promise<void>;
/** A notice must never fail the request it follows. */
const safePush = (...args: Parameters<typeof sendPushNotification>) => { try { return sendPushNotification(...args).catch(() => {}); } catch { return Promise.resolve(); } };
const authService = new AuthorizationService();
export const TASK_PHOTO_MAX = 3;
const PHOTO_EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/** Photo storage keys stay on the server; clients get a count and ask for short-lived URLs. */
function publicTask<T extends { completionPhotos?: string[] | null }>(t: T) {
  const { completionPhotos, ...rest } = t;
  return { ...rest, photoCount: completionPhotos?.length || 0 };
}

const nameOf = (u?: { fullName?: string | null; username?: string | null } | null) => u?.fullName || u?.username || 'Quản lý';
/** "11:30 05/11" in Vietnam time, built from parts (ICU builds differ on the vi-VN separator). */
const vnTime = (d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.hour}:${p.minute} ${p.day}/${p.month}`;
};

async function namesById(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((v): v is string => !!v))];
  if (!unique.length) return new Map<string, string>();
  const users = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, fullName: true, username: true } });
  return new Map(users.map(u => [u.id, nameOf(u)]));
}

/** Tell the assigner (when someone else) that the task is done. Never blocks the response. */
function notifyDone(task: { id: string; name: string; assignedTo: string; createdById: string | null }, assigneeName: string, note?: string | null, photos = 0) {
  if (!task.createdById || task.createdById === task.assignedTo) return;
  const body = note?.trim() || (photos ? `Có ${photos} ảnh` : 'Bấm để xem');
  void safePush(task.createdById, `${assigneeName} đã xong: ${task.name}`, body, { type: 'TASK_DONE', taskId: task.id });
}

export const getTasks = async (req: AuthorizedRequest, res: Response) => {
  const { userId } = req.params;
  const authUser = req.authUser;

  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Use AuthorizationService for scope check instead of manual role check.
  // Use tracking.view as a proxy permission for tasks since tasks.view is missing.
  try {
    const canView = await authService.canAccessResource(authUser, 'tracking.view', 'User', userId);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden: Outside of allowed scope or missing permission' });
    }
    const tasks = await prisma.task.findMany({
      where: {
        assignedTo: userId,
        organizationId: authUser.organizationId
      },
      include: { points: true },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    const names = await namesById(tasks.map(t => t.createdById));
    res.json(tasks.map(t => ({ ...publicTask(t), createdByName: t.createdById ? names.get(t.createdById) || null : null })));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
};

/**
 * POST /tasks — giao việc. One task per assignee. Who can be assigned follows the caller's existing
 * tracking.view scope (a manager: the departments/teams they manage; staff: only themselves).
 */
export const createTasks = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
  const parsed = createTasksSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ' });
  const { name, description, requirePhoto, points } = parsed.data;
  const assigneeIds = [...new Set(parsed.data.assigneeIds)];
  const dueAt = parsed.data.dueAt ? new Date(parsed.data.dueAt) : null;

  try {
    const allowed = await Promise.all(assigneeIds.map(id => authService.canAccessResource(authUser, 'tracking.view', 'User', id)));
    if (allowed.some(ok => !ok)) return res.status(403).json({ error: 'Chỉ giao được việc cho người trong phạm vi bạn quản lý' });
    // NV1 (B258): Kế toán takes no tasks (B240f app: no Việc tab; the role cannot read tasks), so say why instead of a task nobody sees
    if (await prisma.user.count({ where: { id: { in: assigneeIds }, organizationId: authUser.organizationId, role: 'ACCOUNTANT' } })) return res.status(400).json({ error: 'Kế toán không nhận việc trên app, chọn người khác' });
    const active = await prisma.user.count({ where: { id: { in: assigneeIds }, organizationId: authUser.organizationId, isActive: true } });
    if (active !== assigneeIds.length) return res.status(400).json({ error: 'Có người không còn hoạt động' });

    const tasks = await prisma.$transaction(assigneeIds.map(assignedTo => prisma.task.create({
      data: {
        name, description: description || null, assignedTo, organizationId: authUser.organizationId, createdById: authUser.id, dueAt, requirePhoto,
        ...(points.length ? { points: { create: points.map((p, order) => ({ name: p.name, latitude: p.latitude, longitude: p.longitude, order })) } } : {}),
      },
      include: { points: true },
    })));
    const me = await prisma.user.findUnique({ where: { id: authUser.id }, select: { fullName: true, username: true } });
    const body = `${nameOf(me)} giao${dueAt ? ` · hạn ${vnTime(dueAt)}` : ''}`;
    for (const t of tasks) if (t.assignedTo !== authUser.id) void safePush(t.assignedTo, `Việc mới: ${t.name}`, body, { type: 'TASK_ASSIGNED', taskId: t.id });
    logAuditEvent({ req, action: 'TASK_ASSIGN', resourceType: 'Task', resourceId: tasks[0]?.id, metadata: { name, count: tasks.length } });
    res.status(201).json({ data: tasks.map(publicTask) });
  } catch (error) {
    console.error('[tasks] create failed');
    res.status(500).json({ error: 'Không giao được việc, thử lại sau' });
  }
};

/** GET /tasks/assigned — what I assigned to others (newest first). */
export const getAssignedTasks = async (req: AuthorizedRequest, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const tasks = await prisma.task.findMany({
      where: { organizationId: authUser.organizationId, createdById: authUser.id },
      include: { user: { select: { id: true, fullName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ data: tasks.map(({ user, ...t }) => ({ ...publicTask(t), assigneeName: nameOf(user) })) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch assigned tasks' });
  }
};

export const updateTaskStatus = async (req: AuthorizedRequest, res: Response) => {
  const { taskId } = req.params;
  const authUser = req.authUser;

  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const parsed = updateTaskStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task status' });
  }
  const { status } = parsed.data;

  try {
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    // Quick ownership/org check
    if (task.organizationId !== authUser.organizationId || task.assignedTo !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (status === 'COMPLETED' && task.requirePhoto && task.status !== 'COMPLETED') {
      return res.status(409).json({ error: 'Việc này cần ảnh khi báo xong', code: 'PHOTO_REQUIRED' });
    }

    const updatedTask = await prisma.task.update({
      where: { id: taskId },
      data: { status, completedAt: status === 'COMPLETED' ? (task.completedAt || new Date()) : null }
    });
    if (status === 'COMPLETED' && task.status !== 'COMPLETED') {
      const names = await namesById([authUser.id]);
      notifyDone(task, names.get(authUser.id) || 'Nhân viên');
    }
    if (status !== task.status) logAuditEvent({ req, action: 'TASK_STATUS', resourceType: 'Task', resourceId: task.id, metadata: { name: task.name, before: task.status, status } });
    res.json(publicTask(updatedTask));
  } catch (error) {
    res.status(500).json({ error: 'Failed to update task status' });
  }
};

/** POST /tasks/:taskId/complete (multipart: up to 3 `photos`, optional `note`) — báo xong, by the assignee. */
export const completeTask = async (req: AuthorizedRequest, res: Response) => {
  const { taskId } = req.params;
  const authUser = req.authUser;
  if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
  const parsed = completeTaskSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ' });
  const files = ((req as any).files as Express.Multer.File[] | undefined) || [];
  if (files.length > TASK_PHOTO_MAX) return res.status(400).json({ error: `Tối đa ${TASK_PHOTO_MAX} ảnh` });
  if (files.some(f => !PHOTO_EXT[f.mimetype])) return res.status(400).json({ error: 'Ảnh phải là JPG, PNG hoặc WEBP' });

  try {
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (task.organizationId !== authUser.organizationId || task.assignedTo !== authUser.id) return res.status(403).json({ error: 'Forbidden' });
    if (task.status === 'COMPLETED') return res.json({ data: publicTask(task) }); // retry after a lost response
    if (task.requirePhoto && files.length === 0) return res.status(400).json({ error: 'Việc này cần ít nhất 1 ảnh', code: 'PHOTO_REQUIRED' });

    const keys: string[] = [];
    try {
      for (const f of files) {
        const key = `${authUser.organizationId}/tasks/${task.id}/${crypto.randomUUID()}${PHOTO_EXT[f.mimetype]}`;
        await uploadCheckinPhotoBuffer(f.buffer, key, f.mimetype);
        keys.push(key);
      }
    } catch {
      for (const k of keys) { try { await deleteStorageObject('checkins', k); } catch { /* best effort */ } }
      return res.status(500).json({ error: 'Không tải được ảnh, thử lại' });
    }

    const note = parsed.data.note?.trim() || null;
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { status: 'COMPLETED', completedAt: new Date(), completionNote: note, completionPhotos: keys },
    });
    const names = await namesById([authUser.id]);
    notifyDone(task, names.get(authUser.id) || 'Nhân viên', note, keys.length);
    logAuditEvent({ req, action: 'TASK_STATUS', resourceType: 'Task', resourceId: task.id, metadata: { name: task.name, before: task.status, status: 'COMPLETED', photos: keys.length } });
    res.json({ data: publicTask(updated) });
  } catch (error) {
    res.status(500).json({ error: 'Không báo xong được, thử lại' });
  }
};

/** GET /tasks/:taskId/photos — short-lived URLs for the assignee, the assigner, or whoever may see the assignee's history. */
export const getTaskPhotos = async (req: AuthorizedRequest, res: Response) => {
  const { taskId } = req.params;
  const authUser = req.authUser;
  if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task || task.organizationId !== authUser.organizationId) return res.status(404).json({ error: 'Task not found' });
    const mine = task.assignedTo === authUser.id || task.createdById === authUser.id;
    if (!mine && !(await authService.canAccessResource(authUser, 'tracking.history', 'User', task.assignedTo))) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const keys = (task.completionPhotos || []).filter(k => !k.includes('..'));
    const urls = await Promise.all(keys.map(k => getSignedUrl('checkins', k, 300)));
    res.json({ data: urls });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load task photos' });
  }
};

export const updateTaskPointStatus = async (req: AuthorizedRequest, res: Response) => {
  const { pointId } = req.params;
  const authUser = req.authUser;

  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const parsed = updateTaskPointStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task point status' });
  }
  const { status } = parsed.data;

  try {
    const point = await prisma.taskPoint.findUnique({
      where: { id: pointId },
      include: { task: true }
    });
    if (!point) return res.status(404).json({ error: 'TaskPoint not found' });

    // Quick ownership/org check
    if (point.task.organizationId !== authUser.organizationId || point.task.assignedTo !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const updatedPoint = await prisma.taskPoint.update({
      where: { id: pointId },
      data: { status }
    });
    res.json(updatedPoint);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update task point status' });
  }
};
