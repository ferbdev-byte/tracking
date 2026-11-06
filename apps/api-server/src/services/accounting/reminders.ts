/**
 * Làm lại Kế toán, đợt 5 — nhắc việc kế toán. During the working day the organisation's ACCOUNTANT users get, at most once a
 * day per person and per kind, an in-app notification (the existing Notification table) and a push (deliverPushNotification)
 * saying HOW MANY items wait:
 *   - DEBT_DUE: debts due within 7 days or already overdue (the same rule as the "Công nợ đến hạn" task);
 *   - BANK_WAITING: statement lines still to classify or to book (the "Phân loại" and "Ghi sổ" tasks);
 *   - MISSING_DOCUMENT: spending recorded "without a document yet" more than 7 days ago (the "Bổ sung chứng từ" task).
 * The text never carries an amount, a name or any detail of a line or record. Recipients: the ACCOUNTANT users only (the
 * owner has not chosen others yet). "At most once a day" is enforced by the database: the notification id is derived from
 * (person, kind, Vietnam day), so a second run, a second server or two runs at once hit the primary key and write — and push —
 * nothing more. Reading only: nothing about money is written here.
 */
import { Prisma } from "@prisma/client";
import { hasSalaryAdvances, stableId } from "./salaryAdvanceHook";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Push = (userId: string, title: string, body: string, data: Record<string, unknown>) => Promise<void>;

export const REMINDER_KINDS = ["DEBT_DUE", "BANK_WAITING", "MISSING_DOCUMENT"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
/** Counts only: no amount, no partner, no line or record detail ever goes into a push. */
export const REMINDER_TEXT: Record<ReminderKind, (n: number) => { title: string; body: string }> = {
  DEBT_DUE: (n) => ({ title: "Nhắc công nợ", body: `Có ${n} khoản công nợ đến hạn trong 7 ngày tới hoặc đã quá hạn. Mở Kế toán để xem.` }),
  BANK_WAITING: (n) => ({ title: "Nhắc sao kê", body: `Có ${n} dòng sao kê đang chờ phân loại hoặc ghi sổ.` }),
  MISSING_DOCUMENT: (n) => ({ title: "Nhắc chứng từ", body: `Có ${n} khoản chi chưa có chứng từ quá 7 ngày. Chụp hoặc tải chứng từ lên hồ sơ.` }),
};

const TODAY = Prisma.sql`(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

/** How many items of each kind wait in one organisation (the same conditions as the matching groups of /accounting/tasks). */
export async function reminderCounts(db: DB, org: string): Promise<Record<ReminderKind, number>> {
  const noAdvance = (await hasSalaryAdvances(db))
    ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "SalaryAdvance" sa WHERE sa."entryId"=e."id" AND sa."organizationId"=e."organizationId")`
    : Prisma.empty;
  const [debts, lines, documents] = await Promise.all([
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingEntry" e
      WHERE e."organizationId"=${org} AND e."status"='APPROVED' AND e."kind" IN ('RECEIVABLE','PAYABLE') AND e."dueDate"<=(${TODAY}+7)
        AND e."amount" > COALESCE((SELECT SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END)
          FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId"
          WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0)`,
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" b
      WHERE b."organizationId"=${org} AND b."movementId" IS NULL AND b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')
        AND b."classification" IN ('UNCLASSIFIED','REVENUE','EXPENSE','PURCHASE','ADVANCE','ADVANCE_RETURN')`,
    db.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT COUNT(*)::int AS n FROM "AccountingEntry" e
      WHERE e."organizationId"=${org} AND e."status"='APPROVED' AND e."kind" IN ('EXPENSE','PAYABLE','TRANSFER_OUT') AND e."missingDocumentReason"<>''
        AND e."createdAt"<NOW()-INTERVAL '7 days'
        AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId")${noAdvance}`),
  ]);
  return { DEBT_DUE: debts[0].n, BANK_WAITING: lines[0].n, MISSING_DOCUMENT: documents[0].n };
}

/** Active ACCOUNTANT users per organisation (role column or role record, as everywhere else). */
async function accountants(db: DB) {
  return db.$queryRaw<{ id: string; organizationId: string }[]>`SELECT u."id",u."organizationId" FROM "User" u LEFT JOIN "Role" r ON r."id"=u."roleId"
    WHERE u."isActive"=TRUE AND (u."role"='ACCOUNTANT' OR r."name"='ACCOUNTANT') ORDER BY u."organizationId",u."id"`;
}

/**
 * One pass for every organisation. Returns what was created this time (a repeated pass the same day creates nothing).
 * `day` (yyyy-mm-dd, Vietnam) defaults to the database's today; `push` defaults to deliverPushNotification.
 */
export async function runAccountingReminders(db: DB, opts: { day?: string; push?: Push } = {}) {
  const day = opts.day ?? (await db.$queryRaw<{ day: string }[]>`SELECT to_char(${TODAY},'YYYY-MM-DD') AS day`)[0].day;
  const push: Push = opts.push ?? ((...args) => require("../notification").deliverPushNotification(...args));
  const people = await accountants(db);
  const created: { userId: string; organizationId: string; kind: ReminderKind; count: number }[] = [];
  const counted = new Map<string, Record<ReminderKind, number>>();
  for (const p of people) {
    if (!counted.has(p.organizationId)) counted.set(p.organizationId, await reminderCounts(db, p.organizationId));
    const counts = counted.get(p.organizationId)!;
    for (const kind of REMINDER_KINDS) {
      if (!counts[kind]) continue;
      const { title, body } = REMINDER_TEXT[kind](counts[kind]);
      const inserted = await db.$executeRaw`INSERT INTO "Notification" ("id","organizationId","userId","type","title","body","isRead","timestamp","resourceType","resourceId")
        VALUES (${stableId("accounting-reminder", p.organizationId, p.id, kind, day)},${p.organizationId},${p.id},'ACCOUNTING_REMINDER',${title},${body},FALSE,NOW(),'AccountingReminder',${kind})
        ON CONFLICT ("id") DO NOTHING`;
      if (!inserted) continue; // already reminded today
      created.push({ userId: p.id, organizationId: p.organizationId, kind, count: counts[kind] });
      // after the notification is saved; a failed push never undoes it (the bell still shows it)
      await push(p.id, title, body, { type: "ACCOUNTING_REMINDER", kind }).catch(() => undefined);
    }
  }
  return { day, created };
}
