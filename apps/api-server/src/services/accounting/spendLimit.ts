/**
 * Duyệt chi (B116 GĐ1). A spending record above the limit is not recorded by the accountant directly: it is sent as "Xin chi"
 * (SUBMIT) and only the SUPER_ADMIN approves or refuses it. The limit is the owner's, kept per organisation in SystemSetting
 * (key below, value a JSON string of whole đồng); with nothing saved the default applies. Payroll keeps its own approval.
 * A large outgoing ACB line that no owner-approved record explains is "chi lớn chưa duyệt": red on the owner's list and told.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, isAccountingOwner, text } from "./rules";
import type { Actor } from "./workflow";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const SPEND_LIMIT_KEY = "accounting.spendLimit";
/** Not decided by the owner yet: editable on Thiết lập. */
export const DEFAULT_SPEND_LIMIT = BigInt(5000000);
/** Spending kinds the limit covers (payroll has its own approval; transfers between cash and bank are not spending). */
export const SPEND_KINDS = ["EXPENSE", "PAYABLE", "ADVANCE"];
/** Bank lines before the rule existed were never asked for approval: never reported. */
export const SPEND_APPROVAL_SINCE = "2026-12-15";

export const needsOwnerApproval = (kind: string, amount: unknown, limit: bigint) =>
  SPEND_KINDS.includes(kind) && BigInt(String(amount)) > limit;

let systemSettingSeen = false;
export async function spendLimit(db: Pick<DB, "$queryRaw">, org: string): Promise<bigint> {
  // SystemSetting predates the accounting tables; an environment without it (test fixtures) uses the default.
  // B255: once seen, the table is not looked up again in this process (one round trip less on every accounting page).
  if (!systemSettingSeen) {
    const has = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."SystemSetting"') IS NOT NULL AS ok`;
    if (!has[0]?.ok) return DEFAULT_SPEND_LIMIT;
    systemSettingSeen = true;
  }
  const rows = await db.$queryRaw<{ v: string | null }[]>`SELECT "value" #>> '{}' AS v FROM "SystemSetting" WHERE "organizationId"=${org} AND "key"=${SPEND_LIMIT_KEY}`;
  const v = rows[0]?.v;
  return v && /^[1-9]\d{0,11}$/.test(v) ? BigInt(v) : DEFAULT_SPEND_LIMIT;
}

export async function setSpendLimit(tx: DB, actor: Actor, input: any) {
  if (!isAccountingOwner(actor.role)) throw new AccountingError("Chỉ chủ công ty đổi mức chi phải duyệt.", 403, { code: "OWNER_ONLY" });
  const raw = String(input?.amount ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!/^[1-9]\d{0,11}$/.test(raw)) throw new AccountingError("Nhập mức chi là số tiền lớn hơn 0.", 400);
  const before = await spendLimit(tx, actor.organizationId);
  await tx.$executeRaw`INSERT INTO "SystemSetting" ("id","organizationId","key","value","updatedAt") VALUES (${randomUUID()},${actor.organizationId},${SPEND_LIMIT_KEY},to_jsonb(${raw}::text),NOW())
    ON CONFLICT ("organizationId","key") DO UPDATE SET "value"=EXCLUDED."value","updatedAt"=NOW()`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_SPEND_LIMIT','SystemSetting',${SPEND_LIMIT_KEY},${JSON.stringify({ role: actor.role, result: "SUCCESS", before: before.toString(), after: raw })})`;
  return BigInt(raw);
}

/** A record the owner approved: approved by the SUPER_ADMIN (APPROVE) or recorded by them directly (POST_DIRECT). */
const ownerApproved = (alias: string) => Prisma.sql`EXISTS (SELECT 1 FROM "AccountingHistory" h WHERE h."entryId"=${Prisma.raw(alias)}."id" AND h."organizationId"=${Prisma.raw(alias)}."organizationId" AND h."action" IN ('APPROVE','POST_DIRECT') AND h."detail"->>'byOwner'='true')`;

/**
 * Large outgoing bank lines with no approval behind them: no owner-approved spending record of the same amount within 3 days,
 * not matched to one, not a cash withdrawal, payroll or the holder's own money, and not cleared by the owner already.
 */
export function bigSpendCondition(org: string, limit: bigint) {
  return Prisma.sql`b."organizationId"=${org} AND b."isSandbox"=FALSE AND b."direction"='OUT' AND b."amount">${limit} AND b."date">=${SPEND_APPROVAL_SINCE}::date
    AND b."classification" NOT IN ('INTERNAL_TRANSFER','PERSONAL','FUNDING')
    AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" m JOIN "AccountingEntry" me ON me."id"=m."entryId" AND me."organizationId"=m."organizationId"
      WHERE m."id"=b."movementId" AND m."organizationId"=b."organizationId" AND (me."kind" IN ('TRANSFER_OUT','PAYROLL') OR ${ownerApproved("me")}))
    AND NOT EXISTS (SELECT 1 FROM "AccountingEntry" e WHERE e."organizationId"=b."organizationId" AND e."status"='APPROVED' AND e."kind" IN ('EXPENSE','PAYABLE','ADVANCE')
      AND e."amount"=b."amount" AND e."date" BETWEEN b."date"-3 AND b."date"+3 AND ${ownerApproved("e")})
    AND NOT EXISTS (SELECT 1 FROM "AccountingBankHistory" bh WHERE bh."transactionId"=b."id" AND bh."organizationId"=b."organizationId" AND bh."action"='OWNER_OK_SPEND')`;
}

/** `importId`: only the lines that one statement import added. */
export async function bigSpends(db: Pick<DB, "$queryRaw">, org: string, limit: bigint, take = 5, importId?: string) {
  const only = importId ? Prisma.sql` AND b."importId"=${importId}` : Prisma.empty;
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT b."id",b."date",b."amount"::text AS amount,b."description",COALESCE(a."name",b."account") AS account,COUNT(*) OVER()::int AS "groupTotal"
    FROM "AccountingBankTransaction" b LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    WHERE ${bigSpendCondition(org, limit)}${only} ORDER BY b."date" DESC,b."id" LIMIT ${take}`);
  return { total: rows.length ? Number(rows[0].groupTotal) : 0, items: rows };
}

/** The owner says a large line is in order (spent with their agreement outside the app). Kept in the line's history and the audit log. */
export async function okBigSpend(tx: DB, actor: Actor, lineId: string, input: any) {
  if (!isAccountingOwner(actor.role)) throw new AccountingError("Chỉ chủ công ty duyệt khoản chi lớn.", 403, { code: "OWNER_ONLY" });
  const note = text(input?.note || "", 300, false);
  const line = (await tx.$queryRaw<any[]>`SELECT "id","direction" FROM "AccountingBankTransaction" WHERE "id"=${lineId} AND "organizationId"=${actor.organizationId} FOR UPDATE`)[0];
  if (!line) throw new AccountingError("Không tìm thấy dòng sao kê.", 404);
  if (line.direction !== "OUT") throw new AccountingError("Chỉ duyệt được dòng tiền ra.", 409);
  await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${line.id},${actor.id},'OWNER_OK_SPEND',${JSON.stringify({ note })}::jsonb)`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BIG_SPEND_OK','AccountingBankTransaction',${line.id},${JSON.stringify({ role: actor.role, result: "SUCCESS" })})`;
}
