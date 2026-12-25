/**
 * Làm lại Kế toán, đợt 5 — nhắc việc kế toán. During the working day the organisation's ACCOUNTANT users get, at most once a
 * day per person and per kind, an in-app notification (the existing Notification table) and a push (deliverPushNotification)
 * saying HOW MANY items wait:
 *   - DEBT_DUE: debts due within 7 days or already overdue (the same rule as the "Công nợ đến hạn" task);
 *   - MISSING_DOCUMENT: spending recorded "without a document yet" more than 7 days ago (the "Bổ sung chứng từ" task).
 * No statement reminder: statements are the SUPER_ADMIN's alone (owner decision 06/11/2026), the accountant never sees them.
 * The text never carries an amount, a name or any detail of a line or record. Recipients: the ACCOUNTANT users only (the
 * owner has not chosen others yet). "At most once a day" is enforced by the database: the notification id is derived from
 * (person, kind, Vietnam day), so a second run, a second server or two runs at once hit the primary key and write — and push —
 * nothing more. Reading only: nothing about money is written here.
 */
import { Prisma } from "@prisma/client";
import { hasSalaryAdvances, stableId } from "./salaryAdvanceHook";
import { POSTABLE } from "./bankPosting";
import { scrapOn } from "./features";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Push = (userId: string, title: string, body: string, data: Record<string, unknown>) => Promise<void>;

export const REMINDER_KINDS = ["DEBT_DUE", "MISSING_DOCUMENT", "PAPER_EXPIRING"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
/** Counts only: no amount, no partner, no line or record detail ever goes into a push. */
export const REMINDER_TEXT: Record<ReminderKind, (n: number) => { title: string; body: string }> = {
  DEBT_DUE: (n) => ({ title: "Nhắc công nợ", body: `Có ${n} khoản công nợ đến hạn trong 7 ngày tới hoặc đã quá hạn. Mở Kế toán để xem.` }),
  MISSING_DOCUMENT: (n) => ({ title: "Nhắc chứng từ", body: `Có ${n} khoản chi chưa có chứng từ quá 7 ngày. Chụp hoặc tải chứng từ lên hồ sơ.` }),
  PAPER_EXPIRING: (n) => ({ title: "Nhắc giấy tờ hết hạn", body: `Có ${n} giấy tờ hoặc hợp đồng hết hạn trong 30 ngày tới. Mở Kế toán để xem.` }),
};
/**
 * Biến động ACB (07/11/2026): the KEEPER of an account (not every accountant, never a statement reminder) is reminded of the
 * movements on the account they keep that still wait for their press — the feed's WAITING and MACHINE lines. Count only.
 */
export const BANK_FEED_TEXT = (n: number) => ({ title: "Nhắc biến động ACB", body: `Có ${n} biến động ACB chờ bạn xác nhận. Mở Biến động ACB để xác nhận.` });
export async function keeperWaiting(db: DB, org: string, userId: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" b
    JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    WHERE b."organizationId"=${org} AND a."keeperUserId"=${userId} AND a."type"='BANK' AND a."bookTreatment"='COMPANY' AND a."isActive"=TRUE
      AND b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL') AND b."movementId" IS NULL
      AND (b."classification"='UNCLASSIFIED' OR b."classification" = ANY(${Object.keys(POSTABLE)}::text[]))`;
  return rows[0]?.n ?? 0;
}

const TODAY = Prisma.sql`(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

/** How many items of each kind wait in one organisation (the same conditions as the matching groups of /accounting/tasks). */
export async function reminderCounts(db: DB, org: string): Promise<Record<ReminderKind, number>> {
  const noAdvance = (await hasSalaryAdvances(db))
    ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "SalaryAdvance" sa WHERE sa."entryId"=e."id" AND sa."organizationId"=e."organizationId")`
    : Prisma.empty;
  const [debts, documents] = await Promise.all([
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingEntry" e
      WHERE e."organizationId"=${org} AND e."status"='APPROVED' AND e."kind" IN ('RECEIVABLE','PAYABLE') AND e."dueDate"<=(${TODAY}+7)
        AND e."amount" > COALESCE((SELECT SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END)
          FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId"
          WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0)`,
    db.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT COUNT(*)::int AS n FROM "AccountingEntry" e
      WHERE e."organizationId"=${org} AND e."status"='APPROVED' AND e."kind" IN (${Prisma.join(scrapOn() ? ["EXPENSE", "PAYABLE", "TRANSFER_OUT"] : ["EXPENSE", "TRANSFER_OUT"])}) AND e."missingDocumentReason"<>''
        AND e."createdAt"<NOW()-INTERVAL '7 days'
        AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId")${noAdvance}`),
  ]);
  // Bước 5 (DAC-TA-WEB-CAP-CAO.md): papers ending within 30 days (or already ended) and contracts ending within 30 days — the
  // "Giấy tờ / Hợp đồng sắp hết hạn" tasks. Tables of older releases may be missing: then there is nothing to count.
  const [has] = await db.$queryRaw<{ papers: boolean; contracts: boolean }[]>`SELECT
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='AccountingFile' AND column_name='expiresAt') AS "papers",
      to_regclass('public."AccountingContract"') IS NOT NULL AS "contracts"`;
  const papers = has?.papers ? (await db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "organizationId"=${org} AND "expiresAt" IS NOT NULL AND "expiresAt"<=(${TODAY}+30)`)[0].n : 0;
  const contracts = has?.contracts ? (await db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AccountingContract" WHERE "organizationId"=${org} AND "endDate" BETWEEN ${TODAY} AND (${TODAY}+30)`)[0].n : 0;
  // B242: with the scrap trade off, debts are no longer reminded (same rule as the task list, which hides them)
  return { DEBT_DUE: scrapOn() ? debts[0].n : 0, MISSING_DOCUMENT: documents[0].n, PAPER_EXPIRING: papers + contracts };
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
  const created: { userId: string; organizationId: string; kind: ReminderKind | "BANK_FEED"; count: number }[] = [];
  const counted = new Map<string, Record<ReminderKind, number>>();
  const remind = async (p: { id: string; organizationId: string }, kind: ReminderKind | "BANK_FEED", count: number) => {
    const { title, body } = kind === "BANK_FEED" ? BANK_FEED_TEXT(count) : REMINDER_TEXT[kind](count);
    const inserted = await db.$executeRaw`INSERT INTO "Notification" ("id","organizationId","userId","type","title","body","isRead","timestamp","resourceType","resourceId")
      VALUES (${stableId("accounting-reminder", p.organizationId, p.id, kind, day)},${p.organizationId},${p.id},'ACCOUNTING_REMINDER',${title},${body},FALSE,NOW(),'AccountingReminder',${kind})
      ON CONFLICT ("id") DO NOTHING`;
    if (!inserted) return; // already reminded today
    created.push({ userId: p.id, organizationId: p.organizationId, kind, count });
    // after the notification is saved; a failed push never undoes it (the bell still shows it)
    await push(p.id, title, body, { type: "ACCOUNTING_REMINDER", kind }).catch(() => undefined);
  };
  for (const p of people) {
    if (!counted.has(p.organizationId)) counted.set(p.organizationId, await reminderCounts(db, p.organizationId));
    const counts = counted.get(p.organizationId)!;
    for (const kind of REMINDER_KINDS) if (counts[kind]) await remind(p, kind, counts[kind]);
    const waiting = await keeperWaiting(db, p.organizationId, p.id);
    if (waiting) await remind(p, "BANK_FEED", waiting);
  }
  return { day, created };
}
