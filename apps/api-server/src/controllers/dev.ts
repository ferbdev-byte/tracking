import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

const count = z.number().int().min(0).max(100000000);
const time = z.string().datetime().nullable();
const reasons = ['POLICY_BEFORE_WORK', 'POLICY_LUNCH_BREAK', 'POLICY_AFTER_WORK', 'NO_USER_ID', 'LOW_ACCURACY', 'SHIFT_ON_BREAK', 'DB_ERROR'] as const;
export const snapshotSchema = z.object({
  deviceId: z.string().uuid(), capturedAt: z.string().datetime(),
  appVersion: z.string().max(64), runtimeVersion: z.string().max(128).nullable(),
  updateId: z.string().uuid().nullable(), channel: z.string().max(64).nullable(),
  taskReceived: count.nullable().optional(),
  pending: count, synced: count, quarantined: count, oldestPendingAt: time,
  lastSyncAt: time, lastTaskRunAt: time,
  lastSyncResult: z.enum(['SUCCESS', 'FAILED']).nullable(), lastErrorStatus: z.number().int().min(100).max(599).nullable(),
  backgroundRunning: z.boolean(), isSyncing: z.boolean(),
  dropped: z.object(Object.fromEntries(reasons.map(reason => [reason, count.optional()])) as Record<typeof reasons[number], z.ZodOptional<typeof count>>).strict(),
}).strict();
const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
  from: z.string().datetime().optional(), to: z.string().datetime().optional(),
}).strict();
const TTL_MS = 7 * 86400000;
export async function deleteExpiredDevSnapshots() {
  if (process.env.DEV_SNAPSHOTS_ENABLED !== 'true') return;
  return prisma.devDiagnosticSnapshot.deleteMany({ where: { receivedAt: { lt: new Date(Date.now() - TTL_MS) } } });
}

// Await audit before returning diagnostic details; never log payload contents.
export async function auditDevRead(req: AuthorizedRequest, resourceType: string, resourceId?: string) {
  await prisma.auditLog.create({ data: { organizationId: req.authUser!.organizationId, actorUserId: req.authUser!.id,
    action: 'DEV_VIEW', resourceType, resourceId: resourceId || null, metadata: null } });
}

export async function createSnapshot(req: AuthorizedRequest, res: Response) {
  if (Buffer.byteLength(JSON.stringify(req.body ?? {}), 'utf8') > 16384) return res.status(413).json({ error: 'Snapshot too large' });
  const parsed = snapshotSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid snapshot' });
  if (Math.abs(Date.now() - Date.parse(parsed.data.capturedAt)) > 15 * 60000) return res.status(400).json({ error: 'Snapshot timestamp out of range' });
  try {
    const row = await prisma.devDiagnosticSnapshot.create({ data: { organizationId: req.authUser!.organizationId,
      actorUserId: req.authUser!.id, deviceId: parsed.data.deviceId, payload: parsed.data }, select: { id: true, receivedAt: true } });
    return res.status(201).json(row);
  } catch { return res.status(500).json({ error: 'Unable to store snapshot' }); }
}

export async function getDevices(req: AuthorizedRequest, res: Response) {
  const parsed = pageSchema.safeParse(req.query);
  if (!parsed.success || parsed.data.from || parsed.data.to) return res.status(400).json({ error: 'Invalid query' });
  try {
    const { limit, cursor } = parsed.data;
    const rows = await prisma.devDiagnosticSnapshot.findMany({
      where: { organizationId: req.authUser!.organizationId, receivedAt: { gte: new Date(Date.now() - TTL_MS) }, ...(cursor ? { deviceId: { gt: cursor } } : {}) },
      distinct: ['deviceId'], orderBy: [{ deviceId: 'asc' }, { receivedAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      select: { deviceId: true, receivedAt: true, payload: true },
    });
    await auditDevRead(req, 'DevDevices');
    return res.json({ data: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].deviceId : null });
  } catch { return res.status(500).json({ error: 'Unable to read devices' }); }
}

export async function getSnapshots(req: AuthorizedRequest, res: Response) {
  const parsed = pageSchema.safeParse(req.query);
  const device = z.string().uuid().safeParse(req.params.deviceId);
  if (!parsed.success || !device.success) return res.status(400).json({ error: 'Invalid query' });
  const { limit, cursor, from, to } = parsed.data;
  const since = from ? new Date(from) : new Date(Date.now() - TTL_MS);
  const until = to ? new Date(to) : new Date();
  if (since > until || since.getTime() < Date.now() - TTL_MS - 1000 || until.getTime() > Date.now() + 1000) return res.status(400).json({ error: 'Range must be within the last seven days' });
  try {
    const scope = { organizationId: req.authUser!.organizationId, deviceId: device.data, receivedAt: { gte: since, lte: until } };
    if (cursor && !await prisma.devDiagnosticSnapshot.findFirst({ where: { ...scope, id: cursor }, select: { id: true } })) return res.status(400).json({ error: 'Invalid cursor' });
    const rows = await prisma.devDiagnosticSnapshot.findMany({ where: scope, orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), select: { id: true, deviceId: true, receivedAt: true, payload: true } });
    if (!cursor && !rows.length) return res.status(404).json({ error: 'Device not found' });
    await auditDevRead(req, 'DevSnapshots', device.data);
    return res.json({ data: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null });
  } catch { return res.status(500).json({ error: 'Unable to read snapshots' }); }
}
