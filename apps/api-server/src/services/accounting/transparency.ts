/**
 * Minh bạch thu chi (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 4; owner 07/11/2026: "khớp chứng từ hóa đơn biến
 * động số dư là đc"). For every money record of a month — optionally of one contract — three checks side by side:
 *   chứng từ  — a paper is attached (or, for money going out, a reason why not was written down);
 *   hóa đơn   — one of the attached papers is filed as an invoice (kho tài liệu kind INVOICE);
 *   ngân hàng — money paid by transfer has been matched to a line of the bank statement; cash is cash.
 * Read only: nothing is written, no money moves. SUPER_ADMIN only (the route says so).
 */
import { Prisma } from "@prisma/client";
import { AccountingError, uuid } from "./rules";
import type { Actor } from "./workflow";

type Reader = { $queryRaw: <T = unknown>(query: TemplateStringsArray | Prisma.Sql, ...values: any[]) => Prisma.PrismaPromise<T> };
const INCOMING = ["INCOME", "RECEIVABLE"];
export const ISSUES = ["NO_DOCUMENT", "NO_INVOICE", "BANK_UNMATCHED", "NOT_PAID"] as const;
export type Issue = (typeof ISSUES)[number];
export type BankState = "MATCHED" | "UNMATCHED" | "CASH" | "NOT_PAID";
export type DocumentState = "ATTACHED" | "REASON" | "NOT_REQUIRED" | "MISSING";

/** The three checks of one record, from its counts (exported for the tests). */
export function checks(r: { kind: string; documents: number; missingDocumentReason: string; hasInvoice: boolean; paid: string; bankMoves: number; cashMoves: number; bankMatched: number }) {
  const document: DocumentState = r.documents > 0 ? "ATTACHED" : r.missingDocumentReason ? "REASON" : INCOMING.includes(r.kind) ? "NOT_REQUIRED" : "MISSING";
  const bank: BankState = BigInt(r.paid || "0") <= BigInt(0) && r.bankMoves + r.cashMoves === 0 ? "NOT_PAID"
    : r.bankMoves === 0 ? "CASH" : r.bankMatched >= r.bankMoves ? "MATCHED" : "UNMATCHED";
  const issues: Issue[] = [];
  if (document === "REASON" || document === "MISSING") issues.push("NO_DOCUMENT");
  if (!r.hasInvoice) issues.push("NO_INVOICE");
  if (bank === "UNMATCHED") issues.push("BANK_UNMATCHED");
  if (bank === "NOT_PAID") issues.push("NOT_PAID");
  return { document, invoice: r.hasInvoice, bank, issues };
}

export async function matching(db: Reader, actor: Actor, query: any) {
  const month = String(query?.month || new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new AccountingError("Tháng không hợp lệ.", 400);
  const contractId = query?.contractId ? uuid(query.contractId) : "";
  const issue = String(query?.issue || "");
  if (issue && !(ISSUES as readonly string[]).includes(issue)) throw new AccountingError("Bộ lọc không hợp lệ.", 400);
  const org = actor.organizationId;
  const byContract = contractId ? Prisma.sql` AND e."contractId"=${contractId}` : Prisma.empty;
  const rows = await db.$queryRaw<any[]>`SELECT e."id",e."kind",e."title",e."party",e."amount"::text AS "amount",to_char(e."date",'YYYY-MM-DD') AS "date",e."status",
      e."contractId",k."code" AS "contractCode",e."missingDocumentReason",
      (SELECT COUNT(*)::int FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId") AS "documents",
      EXISTS (SELECT 1 FROM "AccountingDocument" d JOIN "AccountingFile" f ON f."id"=d."fileId" AND f."organizationId"=d."organizationId"
        WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId" AND f."kind"='INVOICE') AS "hasInvoice",
      (SELECT COALESCE(SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END),0)::text
        FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId"
        WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId") AS "paid",
      (SELECT COUNT(*)::int FROM "AccountingMovement" m WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT' AND m."method"='BANK'
        AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId" AND r."kind"='REVERSAL')) AS "bankMoves",
      (SELECT COUNT(*)::int FROM "AccountingMovement" m WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT' AND m."method"<>'BANK') AS "cashMoves",
      (SELECT COUNT(DISTINCT bm."id")::int FROM "AccountingBankTransaction" bt JOIN "AccountingMovement" bm ON bm."id"=bt."movementId" AND bm."organizationId"=bt."organizationId"
        WHERE bm."entryId"=e."id" AND bt."organizationId"=e."organizationId" AND bm."kind"='PAYMENT' AND bm."method"='BANK') AS "bankMatched"
    FROM "AccountingEntry" e LEFT JOIN "AccountingContract" k ON k."id"=e."contractId" AND k."organizationId"=e."organizationId"
    WHERE e."organizationId"=${org} AND e."status"<>'CANCELLED' AND e."kind" IN ('INCOME','EXPENSE','RECEIVABLE','PAYABLE','ADVANCE')
      AND to_char(e."date",'YYYY-MM')=${month}${byContract}
    ORDER BY e."date" DESC,e."createdAt" DESC,e."id" LIMIT 2000`;
  const all = rows.map((r) => ({ ...r, ...checks(r) }));
  const count = (i: Issue) => all.filter((r) => r.issues.includes(i)).length;
  const sum = (kinds: string[]) => all.filter((r) => kinds.includes(r.kind)).reduce((s, r) => s + BigInt(r.amount), BigInt(0)).toString();
  const summary = {
    month, records: all.length, inTotal: sum(INCOMING), outTotal: sum(["EXPENSE", "PAYABLE", "ADVANCE"]),
    withDocument: all.filter((r) => r.document === "ATTACHED").length, withInvoice: all.filter((r) => r.invoice).length,
    bankRecords: all.filter((r) => r.bank === "MATCHED" || r.bank === "UNMATCHED").length, bankMatched: all.filter((r) => r.bank === "MATCHED").length,
    issues: Object.fromEntries(ISSUES.map((i) => [i, count(i)])) as Record<Issue, number>,
  };
  return { summary, data: issue ? all.filter((r) => r.issues.includes(issue as Issue)) : all };
}
