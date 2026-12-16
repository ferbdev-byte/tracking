import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { DEFAULT_SHIFT, ShiftRule } from '../utils/workMetrics';

type DB = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;
type Actor = { id: string; organizationId: string };

/**
 * B116 GĐ2: shift plans the admin defines and assigns to a person, a team or a department.
 * Resolution for one person: own plan > team plan > department plan > the organisation's default plan > DEFAULT_SHIFT.
 * Only active plans count. Nobody has a plan until the admin makes one, so old timesheets read exactly as before.
 */
export class ShiftPlanError extends Error {
  constructor(message: string, public status = 400, public code = 'INVALID') { super(message); }
}

const invalid = (field: string) => new ShiftPlanError('Ca làm chưa hợp lệ. Kiểm tra lại ô đã điền.', 400, `INVALID_${field.toUpperCase()}`);
const CONTROL = /[\u0000-\u001F\u007F]/g;

/** 'HH:MM' (00:00-24:00) -> minutes from 00:00. */
export function toMinute(field: string, value: unknown): number {
  if (typeof value !== 'string' || !/^\d{1,2}:\d{2}$/.test(value.trim())) throw invalid(field);
  const [h, m] = value.trim().split(':').map(Number);
  const total = h * 60 + m;
  if (m > 59 || total > 1440) throw invalid(field);
  return total;
}

export const toClock = (minute: number | null) => minute == null ? null : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Validates what the screen sends: { name, start, end, breakStart?, breakEnd?, lateGraceMinutes?, days?, isDefault? }. */
export function parsePlan(input: any) {
  const name = typeof input?.name === 'string' ? input.name.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 1 || name.length > 60) throw invalid('name');
  const startMinute = toMinute('start', input?.start);
  const endMinute = toMinute('end', input?.end);
  if (endMinute <= startMinute) throw new ShiftPlanError('Giờ ra phải sau giờ vào. Ca qua đêm chưa hỗ trợ.', 400, 'INVALID_END');
  const hasBreak = !!(input?.breakStart || input?.breakEnd);
  const breakStartMinute = hasBreak ? toMinute('breakStart', input.breakStart) : null;
  const breakEndMinute = hasBreak ? toMinute('breakEnd', input.breakEnd) : null;
  if (hasBreak && !(startMinute < breakStartMinute! && breakStartMinute! < breakEndMinute! && breakEndMinute! < endMinute)) {
    throw new ShiftPlanError('Giờ nghỉ phải nằm trong ca: sau giờ vào, trước giờ ra.', 400, 'INVALID_BREAK');
  }
  const lateGraceMinutes = input?.lateGraceMinutes === undefined ? 15 : input.lateGraceMinutes;
  if (!Number.isInteger(lateGraceMinutes) || lateGraceMinutes < 0 || lateGraceMinutes > 240) throw invalid('lateGraceMinutes');
  const days = input?.days === undefined ? [1, 2, 3, 4, 5, 6] : input.days;
  if (!Array.isArray(days) || days.length < 1 || days.length > 7 || !days.every((d: unknown) => Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 7) || new Set(days).size !== days.length) {
    throw new ShiftPlanError('Chọn ít nhất một ngày làm trong tuần.', 400, 'INVALID_DAYS');
  }
  const isDefault = input?.isDefault === undefined ? false : input.isDefault;
  if (typeof isDefault !== 'boolean') throw invalid('isDefault');
  return { name, startMinute, endMinute, breakStartMinute, breakEndMinute, lateGraceMinutes, days: [...days].sort(), isDefault };
}

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'SHIFT_PLAN',${id},${JSON.stringify(detail)})`;
}

const COLUMNS = Prisma.sql`"id","name","startMinute","endMinute","breakStartMinute","breakEndMinute","lateGraceMinutes","days","isDefault","isActive","version","updatedAt"`;
const view = (r: any) => ({ ...r, start: toClock(r.startMinute), end: toClock(r.endMinute), breakStart: toClock(r.breakStartMinute), breakEnd: toClock(r.breakEndMinute) });

export async function list(db: DB, actor: Actor) {
  const plans = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${COLUMNS} FROM "ShiftPlan" WHERE "organizationId"=${actor.organizationId} ORDER BY "isActive" DESC, "name" LIMIT 200`);
  const assignments = await db.$queryRaw<any[]>`SELECT "id","shiftPlanId","userId","teamId","departmentId" FROM "ShiftPlanAssignment" WHERE "organizationId"=${actor.organizationId} LIMIT 5000`;
  return { plans: plans.map(view), assignments, defaultShift: view({ ...DEFAULT_SHIFT, id: null, name: 'Ca mặc định', isDefault: false, isActive: true }) };
}

async function clearOtherDefault(tx: DB, actor: Actor, keepId: string) {
  await tx.$executeRaw`UPDATE "ShiftPlan" SET "isDefault"=FALSE, "version"="version"+1, "updatedAt"=CURRENT_TIMESTAMP, "updatedBy"=${actor.id} WHERE "organizationId"=${actor.organizationId} AND "isDefault" AND "id"<>${keepId}`;
}

export async function create(tx: DB, actor: Actor, input: any) {
  const p = parsePlan(input);
  const id = randomUUID();
  if (p.isDefault) await clearOtherDefault(tx, actor, id);
  await tx.$executeRaw`INSERT INTO "ShiftPlan" ("id","organizationId","name","startMinute","endMinute","breakStartMinute","breakEndMinute","lateGraceMinutes","days","isDefault","createdBy","updatedBy") VALUES (${id},${actor.organizationId},${p.name},${p.startMinute},${p.endMinute},${p.breakStartMinute},${p.breakEndMinute},${p.lateGraceMinutes},${p.days}::int[],${p.isDefault},${actor.id},${actor.id})`;
  await audit(tx, actor, 'SHIFT_PLAN_CREATE', id, p);
  return { id };
}

/** Edits a plan, or switches it off/on ({ isActive }). A stale version is refused so two admins cannot overwrite each other. */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const rows = await tx.$queryRaw<any[]>`SELECT "id","version","isActive" FROM "ShiftPlan" WHERE "id"=${String(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows[0]) throw new ShiftPlanError('Không tìm thấy ca này.', 404, 'NOT_FOUND');
  if (input?.version !== rows[0].version) throw new ShiftPlanError('Ca này vừa được người khác sửa. Tải lại rồi sửa tiếp.', 409, 'STALE');
  const isActive = input?.isActive === undefined ? rows[0].isActive : input.isActive;
  if (typeof isActive !== 'boolean') throw invalid('isActive');
  const p = parsePlan(input);
  if (p.isDefault && isActive) await clearOtherDefault(tx, actor, id);
  await tx.$executeRaw`UPDATE "ShiftPlan" SET "name"=${p.name},"startMinute"=${p.startMinute},"endMinute"=${p.endMinute},"breakStartMinute"=${p.breakStartMinute},"breakEndMinute"=${p.breakEndMinute},"lateGraceMinutes"=${p.lateGraceMinutes},"days"=${p.days}::int[],"isDefault"=${p.isDefault && isActive},"isActive"=${isActive},"version"="version"+1,"updatedAt"=CURRENT_TIMESTAMP,"updatedBy"=${actor.id} WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  await audit(tx, actor, isActive === rows[0].isActive ? 'SHIFT_PLAN_UPDATE' : (isActive ? 'SHIFT_PLAN_ENABLE' : 'SHIFT_PLAN_DISABLE'), id, { ...p, isActive });
  return { id };
}

const TARGETS = { userId: 'User', teamId: 'Team', departmentId: 'Department' } as const;

/** { userId | teamId | departmentId, shiftPlanId } gives that target the plan; shiftPlanId null takes it back (falls back to the next level). */
export async function assign(tx: DB, actor: Actor, input: any) {
  const keys = (Object.keys(TARGETS) as (keyof typeof TARGETS)[]).filter((k) => input?.[k] != null);
  if (keys.length !== 1 || typeof input[keys[0]] !== 'string') throw new ShiftPlanError('Chọn một người, một tổ hoặc một phòng để gán ca.', 400, 'INVALID_TARGET');
  const key = keys[0], targetId = input[key] as string;
  const table = Prisma.raw(`"${TARGETS[key]}"`); // fixed names from TARGETS, never from the request
  const found = await tx.$queryRaw<any[]>`SELECT "id" FROM ${table} WHERE "id"=${targetId} AND "organizationId"=${actor.organizationId}`;
  if (!found[0]) throw new ShiftPlanError('Không tìm thấy người, tổ hoặc phòng này.', 404, 'TARGET_NOT_FOUND');
  const planId = input.shiftPlanId == null ? null : String(input.shiftPlanId);
  if (planId) {
    const plan = await tx.$queryRaw<any[]>`SELECT "id" FROM "ShiftPlan" WHERE "id"=${planId} AND "organizationId"=${actor.organizationId} AND "isActive"`;
    if (!plan[0]) throw new ShiftPlanError('Ca này không còn dùng hoặc không có.', 404, 'NOT_FOUND');
  }
  const column = Prisma.raw(`"${key}"`);
  await tx.$executeRaw`DELETE FROM "ShiftPlanAssignment" WHERE "organizationId"=${actor.organizationId} AND ${column}=${targetId}`;
  if (planId) {
    await tx.$executeRaw`INSERT INTO "ShiftPlanAssignment" ("id","organizationId","shiftPlanId",${column},"createdBy") VALUES (${randomUUID()},${actor.organizationId},${planId},${targetId},${actor.id})`;
  }
  await audit(tx, actor, planId ? 'SHIFT_PLAN_ASSIGN' : 'SHIFT_PLAN_UNASSIGN', planId || targetId, { [key]: targetId, shiftPlanId: planId });
  return { ok: true };
}

const rule = (r: any): ShiftRule => ({
  startMinute: Number(r.startMinute), endMinute: Number(r.endMinute),
  breakStartMinute: r.breakStartMinute == null ? null : Number(r.breakStartMinute),
  breakEndMinute: r.breakEndMinute == null ? null : Number(r.breakEndMinute),
  lateGraceMinutes: Number(r.lateGraceMinutes), days: (r.days || []).map(Number),
});

/** Plan for every person, in two queries for the whole organisation. A missing table (migration not yet run) reads as "no plans". */
export async function resolveForUsers(db: DB, organizationId: string, users: { id: string; teamId?: string | null; departmentId?: string | null }[]) {
  const result = new Map<string, ShiftRule>();
  let plans: any[] = [], assignments: any[] = [];
  try {
    plans = await db.$queryRaw<any[]>`SELECT "id","startMinute","endMinute","breakStartMinute","breakEndMinute","lateGraceMinutes","days","isDefault" FROM "ShiftPlan" WHERE "organizationId"=${organizationId} AND "isActive"`;
    if (plans.length) assignments = await db.$queryRaw<any[]>`SELECT "shiftPlanId","userId","teamId","departmentId" FROM "ShiftPlanAssignment" WHERE "organizationId"=${organizationId}`;
  } catch (error: any) {
    if (!/ShiftPlan/.test(String(error?.message))) throw error;
  }
  const byId = new Map(plans.map((p) => [p.id, rule(p)]));
  const orgDefault = plans.find((p) => p.isDefault);
  const pick = (k: 'userId' | 'teamId' | 'departmentId', v?: string | null) => v ? byId.get(assignments.find((a) => a[k] === v)?.shiftPlanId) : undefined;
  for (const u of users) {
    result.set(u.id, pick('userId', u.id) || pick('teamId', u.teamId) || pick('departmentId', u.departmentId) || (orgDefault ? byId.get(orgDefault.id)! : DEFAULT_SHIFT));
  }
  return result;
}
