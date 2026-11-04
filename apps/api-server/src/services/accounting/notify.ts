import { Prisma } from "@prisma/client";
import { currentBalance } from "./cashbook";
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
