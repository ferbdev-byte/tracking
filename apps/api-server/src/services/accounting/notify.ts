import { Prisma } from "@prisma/client";
import { currentBalance, ledger } from "./cashbook";
import type { Actor } from "./workflow";
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Push = (
  userId: string,
  title: string,
  body: string,
  data: Record<string, unknown>,
) => Promise<void>;
type Emit = (rooms: string[], payload: Record<string, unknown>) => void;

const vnd = (value: bigint | string) =>
  `${BigInt(value).toLocaleString("vi-VN")}đ`;

/** Push + socket mặc định; nạp muộn để test và route không kéo theo Expo/Socket.IO khi chưa cần. */
function defaults(): { push: Push; emit: Emit } {
  return {
    push: (...args) => require("../notification").sendPushNotification(...args),
    emit: (rooms, payload) => {
      const io = require("../SocketService").getIO();
      io.to(rooms).emit("accounting_activity", payload);
    },
  };
}

async function superAdmins(db: DB, actor: Actor) {
  const rows = await db.$queryRaw<
    { id: string }[]
  >`SELECT u."id" FROM "User" u LEFT JOIN "Role" r ON r."id"=u."roleId" WHERE u."organizationId"=${actor.organizationId} AND u."isActive"=TRUE AND (u."role"='SUPER_ADMIN' OR r."name"='SUPER_ADMIN') AND u."id"<>${actor.id}`;
  return rows.map((r) => r.id);
}

async function send(
  db: DB,
  actor: Actor,
  type: string,
  title: string,
  body: string,
  data: Record<string, unknown>,
  deliver = defaults(),
) {
  const ids = await superAdmins(db, actor);
  if (!ids.length) return;
  await Promise.all(ids.map((id) => deliver.push(id, title, body, { ...data, type })));
  try {
    deliver.emit(
      ids.map((id) => `org:${actor.organizationId}:user:${id}`),
      { type, ...data },
    );
  } catch {
    // Socket chưa khởi tạo (test, script): thông báo đã lưu, chuông sẽ thấy ở lần tải sau.
  }
}

/**
 * Báo ngay cho SUPER_ADMIN sau khi giao dịch kế toán đã commit.
 * Chạy ngoài transaction và không bao giờ làm hỏng phản hồi của thao tác gốc.
 */
export async function afterAction(
  db: DB,
  actor: Actor,
  path: string,
  entryId: string,
  input: any,
  deliver?: { push: Push; emit: Emit },
) {
  try {
    const entries = await db.$queryRaw<
      any[]
    >`SELECT "title","party","category","kind","amount"::text AS amount FROM "AccountingEntry" WHERE "id"=${entryId} AND "organizationId"=${actor.organizationId}`;
    const e = entries[0];
    if (!e) return;
    if (path === "transition" && input?.action === "SUBMIT") {
      await send(
        db,
        actor,
        "ACCOUNTING_REVIEW",
        `Hồ sơ chờ duyệt: ${vnd(e.amount)}`,
        `${e.category} · ${e.title} · ${e.party}`,
        { entryId },
        deliver,
      );
      return;
    }
    if (path === "adjustments") {
      await send(
        db,
        actor,
        "ACCOUNTING_REVIEW",
        "Yêu cầu điều chỉnh chờ duyệt",
        `${e.title} · ${String(input?.reason || "").slice(0, 120)}`,
        { entryId },
        deliver,
      );
      return;
    }
    if (path !== "payments" && path !== "settlements") return;
    if (path === "settlements" && input?.kind !== "CASH_RETURN") return;
    // Khoản chi: id dòng tiền = id yêu cầu. Hoàn ứng: dòng tiền mang settlementId = id yêu cầu.
    const requestId = String(input?.id || "");
    const movements = await db.$queryRaw<
      any[]
    >`SELECT "id","direction","amount"::text AS amount,"method","bankBalanceAfter"::text AS "bankBalanceAfter" FROM "AccountingMovement" WHERE "organizationId"=${actor.organizationId} AND "entryId"=${entryId} AND ("id"=${requestId} OR "settlementId"=${requestId})`;
    const m = movements[0];
    if (!m) return;
    const sign = m.direction === "IN" ? "+" : "−";
    const parts = [e.category, e.title, e.party];
    if (m.method === "BANK") {
      const balance = await currentBalance(db, actor.organizationId);
      if (balance !== null) {
        parts.push(`Số dư còn ${vnd(balance)}`);
        if (m.bankBalanceAfter !== null && BigInt(m.bankBalanceAfter) !== BigInt(balance))
          parts.push(
            `LỆCH ngân hàng ${vnd(BigInt(m.bankBalanceAfter) - BigInt(balance))}`,
          );
      }
    } else parts.push("Tiền mặt");
    await send(
      db,
      actor,
      "ACCOUNTING_CASH",
      `Biến động số dư: ${sign}${vnd(m.amount)}`,
      parts.filter(Boolean).join(" · "),
      { entryId, movementId: m.id },
      deliver,
    );
  } catch (error) {
    console.error("[accounting] Notify failed:", (error as Error)?.message);
  }
}

/**
 * Sau khi ghép một dòng sao kê ACB với khoản đã ghi: so số dư ACB in trên dòng với số dư sổ quỹ tại đúng khoản đó,
 * như cột "Lệch" của sổ quỹ. Không ai phải gõ số dư nữa. Sổ quỹ là sổ của một tài khoản, nên chỉ so khi công ty có
 * đúng một tài khoản ngân hàng đứng tên công ty (tránh báo nhầm). Chỉ báo khi lệch. Không bao giờ làm hỏng thao tác ghép.
 */
export async function afterMatch(
  db: DB,
  actor: Actor,
  bankTransactionId: string,
  deliver?: { push: Push; emit: Emit },
) {
  try {
    const line = (
      await db.$queryRaw<
        any[]
      >`SELECT b."movementId",b."balanceAfter"::text AS "balanceAfter",a."type",a."holderType" FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId" WHERE b."id"=${bankTransactionId} AND b."organizationId"=${actor.organizationId}`
    )[0];
    if (!line?.movementId || line.balanceAfter === null || line.type !== "BANK" || line.holderType !== "COMPANY") return;
    const banks = await db.$queryRaw<
      { n: number }[]
    >`SELECT COUNT(*)::int AS n FROM "AccountingAccount" WHERE "organizationId"=${actor.organizationId} AND "type"='BANK' AND "holderType"='COMPANY' AND "isActive"=TRUE`;
    if (Number(banks[0]?.n) !== 1) return;
    const m = (
      await db.$queryRaw<
        any[]
      >`SELECT m."entryId",m."date"::text AS date,e."title",e."party",e."category" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."id"=${line.movementId} AND m."organizationId"=${actor.organizationId}`
    )[0];
    if (!m) return;
    const book = await ledger(db, actor.organizationId, { from: m.date, to: m.date });
    const row = book.rows.find((r: any) => r.id === line.movementId);
    if (!row?.balanceAfter) return; // trước ngày đầu kỳ, đã đảo, hoặc chưa đặt sổ quỹ
    const diff = BigInt(line.balanceAfter) - BigInt(row.balanceAfter);
    if (diff === BigInt(0)) return;
    await send(
      db,
      actor,
      "ACCOUNTING_CASH",
      `LỆCH ngân hàng ${vnd(diff)}`,
      [m.category, m.title, m.party, `ACB báo ${vnd(line.balanceAfter)}`, `Sổ quỹ ${vnd(row.balanceAfter)}`].filter(Boolean).join(" · "),
      { entryId: m.entryId, movementId: line.movementId, bankTransactionId },
      deliver,
    );
  } catch (error) {
    console.error("[accounting] Notify failed:", (error as Error)?.message);
  }
}
