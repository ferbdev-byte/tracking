import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, date, text } from "./rules";
import type { Actor } from "./workflow";
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
const LIMIT = BigInt(999999999999);
const ROW_LIMIT = 5000;

/** Số dư tùy chọn theo tin nhắn biến động ACB; rỗng = chưa nhập. Cho phép âm vì tài khoản có thể thấu chi. */
export function bankBalance(value: unknown): bigint | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^-?(0|[1-9]\d{0,11})$/.test(value))
    throw new AccountingError(
      "Số dư ngân hàng phải là VND nguyên, không dấu phân cách.",
      400,
    );
  const result = BigInt(value);
  if (result > LIMIT || result < -LIMIT)
    throw new AccountingError("Số dư ngân hàng vượt giới hạn.", 400);
  return result;
}

export async function settings(tx: DB, organizationId: string) {
  const rows = await tx.$queryRaw<
    any[]
  >`SELECT c."account",c."openingBalance"::text AS "openingBalance",c."openingDate"::text AS "openingDate",c."updatedAt",u."fullName" AS "updatedByName" FROM "AccountingCashbook" c JOIN "User" u ON u."id"=c."updatedBy" WHERE c."organizationId"=${organizationId}`;
  return rows[0] || null;
}

export async function saveSettings(tx: DB, actor: Actor, input: any) {
  if (actor.role !== "SUPER_ADMIN")
    throw new AccountingError("Chỉ SUPER_ADMIN đặt số dư đầu kỳ.", 403);
  const account = text(input.account, 80),
    openingDate = date(input.openingDate),
    openingBalance = bankBalance(input.openingBalance),
    note = text(input.note, 1000);
  if (openingBalance === null)
    throw new AccountingError("Nhập số dư đầu kỳ.", 400);
  const before = await settings(tx, actor.organizationId);
  await tx.$executeRaw`INSERT INTO "AccountingCashbook" ("organizationId","account","openingBalance","openingDate","updatedBy") VALUES (${actor.organizationId},${account},${openingBalance},${openingDate}::date,${actor.id}) ON CONFLICT ("organizationId") DO UPDATE SET "account"=EXCLUDED."account","openingBalance"=EXCLUDED."openingBalance","openingDate"=EXCLUDED."openingDate","updatedBy"=EXCLUDED."updatedBy","updatedAt"=NOW()`;
  await tx.$executeRaw`INSERT INTO "AccountingCashbookHistory" ("id","organizationId","actorId","detail") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${JSON.stringify(
    {
      before: before && {
        account: before.account,
        openingBalance: before.openingBalance,
        openingDate: before.openingDate,
      },
      after: { account, openingBalance: String(openingBalance), openingDate },
      note,
    },
  )}::jsonb)`;
}

type Row = {
  id: string;
  date: string;
  createdAt: Date;
  direction: string;
  amount: string;
  bankBalanceAfter: string | null;
  reversed: boolean;
  category: string;
  [key: string]: unknown;
};

/**
 * Số dư chạy chỉ tính dòng tiền chuyển khoản còn hiệu lực từ ngày đầu kỳ.
 * Khoản đã đảo và bút toán đảo đều bỏ khỏi số dư: ngân hàng chưa từng ghi khoản sai,
 * nên số dư hệ thống mới so được với tin nhắn biến động.
 */
export function computeLedger(opening: bigint, rows: Row[]) {
  let running = opening;
  return rows.map((row) => {
    if (row.reversed)
      return {
        ...row,
        balanceAfter: null,
        isMatched: null,
        mismatchAmount: null,
      };
    running += row.direction === "IN" ? BigInt(row.amount) : -BigInt(row.amount);
    const bank =
      row.bankBalanceAfter === null ? null : BigInt(row.bankBalanceAfter);
    return {
      ...row,
      balanceAfter: running.toString(),
      isMatched: bank === null ? null : bank === running,
      mismatchAmount: bank === null ? null : (bank - running).toString(),
    };
  });
}

export async function ledger(
  tx: DB,
  organizationId: string,
  range: { from: string; to: string },
) {
  const setup = await settings(tx, organizationId);
  if (!setup) return { settings: null, rows: [], summary: null };
  const rows = await tx.$queryRaw<
    Row[]
  >`SELECT m."id",m."entryId",m."kind",m."direction",m."amount"::text AS amount,m."reference",m."date"::text AS date,m."note",m."createdAt",m."bankBalanceAfter"::text AS "bankBalanceAfter",e."title",e."party",e."category",e."kind" AS "entryKind",u."fullName" AS "actorName",
    EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId") AS reversed
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" JOIN "User" u ON u."id"=m."createdBy"
    WHERE m."organizationId"=${organizationId} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND m."date">=${setup.openingDate}::date AND m."date"<=${range.to}::date
    ORDER BY m."date",m."createdAt",m."id" LIMIT ${ROW_LIMIT + 1}`;
  if (rows.length > ROW_LIMIT)
    throw new AccountingError(
      "Sổ quỹ quá 5.000 dòng từ ngày đầu kỳ. Đặt lại ngày đầu kỳ gần hơn.",
      400,
    );
  const all = computeLedger(BigInt(setup.openingBalance), rows);
  const active = all.filter((r) => !r.reversed);
  const before = active.filter((r) => r.date < range.from);
  const inRange = all.filter((r) => r.date >= range.from);
  const balanceAt = (list: typeof active) =>
    list.length ? list[list.length - 1].balanceAfter! : setup.openingBalance;
  const totalsByCategory = new Map<
    string,
    { category: string; direction: string; total: bigint }
  >();
  let totalIn = BigInt(0),
    totalOut = BigInt(0);
  for (const r of inRange) {
    if (r.reversed) continue;
    const value = BigInt(r.amount);
    if (r.direction === "IN") totalIn += value;
    else totalOut += value;
    const key = `${r.direction}:${r.category}`;
    const current = totalsByCategory.get(key) || {
      category: String(r.category),
      direction: r.direction,
      total: BigInt(0),
    };
    current.total += value;
    totalsByCategory.set(key, current);
  }
  const lastBank = [...active].reverse().find((r) => r.isMatched !== null);
  return {
    settings: setup,
    rows: inRange,
    summary: {
      openingBalance: balanceAt(before),
      closingBalance: balanceAt(active),
      totalIn: totalIn.toString(),
      totalOut: totalOut.toString(),
      mismatchCount: active.filter((r) => r.isMatched === false).length,
      missingBankCount: inRange.filter(
        (r) => !r.reversed && r.isMatched === null,
      ).length,
      lastBank: lastBank
        ? {
            date: lastBank.date,
            bank: lastBank.bankBalanceAfter,
            system: lastBank.balanceAfter,
            diff: lastBank.mismatchAmount,
          }
        : null,
      totalsByCategory: [...totalsByCategory.values()]
        .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0))
        .map((c) => ({ ...c, total: c.total.toString() })),
    },
  };
}

/** Số dư hiện tại của sổ quỹ (mọi dòng còn hiệu lực đến nay). */
export async function currentBalance(tx: DB, organizationId: string) {
  const setup = await settings(tx, organizationId);
  if (!setup) return null;
  const rows = await tx.$queryRaw<
    any[]
  >`SELECT COALESCE(SUM(CASE WHEN m."direction"='IN' THEN m."amount" ELSE -m."amount" END),0)::text AS net FROM "AccountingMovement" m WHERE m."organizationId"=${organizationId} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND m."date">=${setup.openingDate}::date AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")`;
  return (BigInt(setup.openingBalance) + BigInt(rows[0].net)).toString();
}
