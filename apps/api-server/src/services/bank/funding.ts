import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { maskBankRow, isProtectedLine, seesPrivateDetail, PRIVATE_LINE_MESSAGE } from "../accounting/privacy";
import { AccountingError, date, text, uuid } from "../accounting/rules";
import type { Actor } from "../accounting/workflow";

/**
 * Funding: money the co-founder moves to the accountant. Two bank facts (OUT on one account, IN on another) are
 * linked ONLY by a person, and only on evidence — equal amounts alone never link anything.
 * A funding transfer is not revenue and not an expense; it creates no ledger entry or money movement.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export const WINDOW_MINUTES = 120;

export type Evidence = { code: string; strong: boolean; detail: string };

/** Server-side evidence for pairing two lines. Strong = the bank's own reference is identical on both sides. */
export function evidenceFor(out: any, inn: any): Evidence[] {
  const ev: Evidence[] = [];
  if (String(out.amount) === String(inn.amount)) ev.push({ code: "SAME_AMOUNT", strong: false, detail: "Cùng số tiền." });
  const a = out.occurredAt ? new Date(out.occurredAt).getTime() : null;
  const b = inn.occurredAt ? new Date(inn.occurredAt).getTime() : null;
  if (a !== null && b !== null) {
    const minutes = Math.abs(a - b) / 60000;
    if (minutes <= WINDOW_MINUTES) ev.push({ code: "CLOSE_IN_TIME", strong: false, detail: `Cách nhau ${Math.round(minutes)} phút.` });
  } else if (new Date(out.date).toISOString().slice(0, 10) === new Date(inn.date).toISOString().slice(0, 10)) ev.push({ code: "SAME_DAY", strong: false, detail: "Cùng ngày (chưa có giờ chính xác)." });
  if (out.referenceSource !== "GENERATED" && inn.referenceSource !== "GENERATED" && out.reference && out.reference === inn.reference && !String(out.reference).startsWith("P-"))
    ev.push({ code: "SAME_BANK_REFERENCE", strong: true, detail: `Cùng mã tham chiếu ngân hàng ${out.reference}.` });
  return ev;
}
export const isStrong = (ev: Evidence[]) => ev.some((e) => e.strong);
const prerequisite = (ev: Evidence[]) => ev.some((e) => e.code === "SAME_AMOUNT");

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'AccountingFundingTransfer',${id},${JSON.stringify({ role: actor.role, result: "SUCCESS", ...(detail as object) })})`;
}

const LINE = `b."id",b."accountId",a."name" AS "accountName",a."holderType",b."direction",b."amount"::text AS amount,b."date"::text AS date,b."occurredAt",b."reference",b."referenceSource",b."description",b."visibility",b."classification",b."isSandbox"`;

/**
 * Candidate pairs. Only lines that are still free (no movement, no transfer) are considered. A hidden (HELD) OUT leg of a
 * private account is revealed only through a STRONG match and with its description withheld.
 */
export async function suggestions(db: DB, org: string, opts: { includeWeak?: boolean; sandbox?: boolean; role?: string | null } = {}) {
  const sandbox = opts.sandbox === true;
  const lines = await db.$queryRaw<any[]>(
    Prisma.sql`SELECT ${Prisma.raw(LINE)} FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
      WHERE b."organizationId"=${org} AND b."isSandbox"=${sandbox} AND b."movementId" IS NULL AND b."classification" IN ('UNCLASSIFIED','FUNDING')
        AND NOT EXISTS (SELECT 1 FROM "AccountingFundingTransfer" f WHERE f."outTxId"=b."id" OR f."inTxId"=b."id")
        AND b."date" >= CURRENT_DATE - 60 ORDER BY b."date" DESC LIMIT 2000`,
  );
  const outs = lines.filter((l) => l.direction === "OUT");
  const ins = lines.filter((l) => l.direction === "IN");
  const pairs: any[] = [];
  for (const o of outs) {
    for (const i of ins) {
      if (o.accountId === i.accountId) continue;
      const ev = evidenceFor(o, i);
      if (!prerequisite(ev)) continue; // a funding pair always has equal amounts
      const strong = isStrong(ev);
      const hidden = (l: any) => l.visibility === "HELD";
      if (!strong && (hidden(o) || hidden(i))) continue; // never reveal a private line on a weak guess
      if (!strong && !opts.includeWeak) continue;
      if (!(ev.some((e) => ["CLOSE_IN_TIME", "SAME_DAY", "SAME_BANK_REFERENCE"].includes(e.code)))) continue;
      // HELD lines stay hidden for everyone; an unclassified line of a personal account is readable only by the accountant (Đợt 1, T6)
      const mask = (l: any) => (hidden(l) ? { ...l, description: null, masked: true } : maskBankRow(l, opts.role));
      pairs.push({ strength: strong ? "STRONG" : "WEAK", evidence: ev, out: mask(o), in: mask(i) });
    }
  }
  pairs.sort((x, y) => (x.strength === y.strength ? 0 : x.strength === "STRONG" ? -1 : 1));
  // Lines that wait for the other leg
  const singles = outs.filter((o) => o.classification === "FUNDING" && o.visibility === "SHARED").map((o) => ({ ...o, masked: false }));
  return { pairs: pairs.slice(0, 100), singleLegCandidates: singles.slice(0, 50), windowMinutes: WINDOW_MINUTES };
}

async function lockLine(tx: DB, org: string, id: string) {
  const rows = await tx.$queryRaw<any[]>`SELECT b.*,a."bookTreatment",a."holderType" FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId" WHERE b."id"=${uuid(id)} AND b."organizationId"=${org} FOR UPDATE OF b`;
  if (!rows.length) throw new AccountingError("Không tìm thấy dòng giao dịch.", 404);
  return rows[0];
}
const free = async (tx: DB, line: any) => {
  if (line.movementId) throw new AccountingError(`Giao dịch ${line.reference} đã đối soát với hồ sơ thu/chi nên không phải tiền cấp.`, 409);
  if (!["UNCLASSIFIED", "FUNDING"].includes(line.classification)) throw new AccountingError(`Giao dịch ${line.reference} đã được phân loại là “${line.classification}”. Đổi loại trước nếu đây là tiền cấp.`, 409);
  const used = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingFundingTransfer" WHERE "outTxId"=${line.id} OR "inTxId"=${line.id}`;
  if (used.length) throw new AccountingError(`Giao dịch ${line.reference} đã thuộc một khoản tiền cấp khác.`, 409);
};
/** Linking a held line as funding re-labels it (and so reveals it): without proof that it is the funder's own transfer, only the SUPER_ADMIN may do it. */
function guardPrivate(actor: Actor, lines: any[], strong: boolean) {
  if (strong || seesPrivateDetail(actor.role)) return;
  if (lines.some((l) => l && isProtectedLine(l)))
    throw new AccountingError(`${PRIVATE_LINE_MESSAGE} Chỉ ghép làm tiền cấp khi hai chân có cùng mã tham chiếu ngân hàng; nếu không, để SUPER_ADMIN xác nhận.`, 403, { code: "PRIVATE_LINE_OWNER_ONLY" });
}

async function markFunding(tx: DB, actor: Actor, line: any, transferId: string) {
  if (line.classification !== "FUNDING")
    await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "classification"='FUNDING',"classifiedBy"=${actor.id},"classifiedAt"=NOW() WHERE "id"=${line.id}`;
  // confirming a pair is the explicit consent to reveal a held line to the accounting team
  if (line.visibility === "HELD") await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "visibility"='SHARED' WHERE "id"=${line.id}`;
  await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${line.id},${actor.id},'FUNDING_LINKED',${JSON.stringify({ transferId, wasHeld: line.visibility === "HELD" })}::jsonb)`;
}

/**
 * Confirm a funding transfer. Both legs → CONFIRMED (needs evidence; weak evidence needs an explicit acknowledgement).
 * One leg → PENDING_VERIFICATION, waiting for the other end (e.g. the accountant's account is not connected).
 */
export async function confirm(tx: DB, actor: Actor, input: any) {
  if (input?.confirm !== true) throw new AccountingError("Xác nhận rằng bạn đã kiểm tra hai giao dịch là cùng một lần chuyển tiền cấp.", 400);
  const note = text(input?.note, 500);
  const outId = input?.outTxId ? uuid(input.outTxId) : null;
  const inId = input?.inTxId ? uuid(input.inTxId) : null;
  if (!outId && !inId) throw new AccountingError("Chọn ít nhất một giao dịch.", 400);
  const out = outId ? await lockLine(tx, actor.organizationId, outId) : null;
  const inn = inId ? await lockLine(tx, actor.organizationId, inId) : null;
  if (out && out.direction !== "OUT") throw new AccountingError("Chân chuyển đi phải là giao dịch tiền ra.", 400);
  if (inn && inn.direction !== "IN") throw new AccountingError("Chân nhận phải là giao dịch tiền vào.", 400);
  for (const l of [out, inn]) if (l) await free(tx, l);
  let evidence: Evidence[] = [];
  let status = "PENDING_VERIFICATION";
  let amount: bigint;
  if (out && inn) {
    if (out.accountId === inn.accountId) throw new AccountingError("Hai chân phải thuộc hai tài khoản khác nhau.", 400);
    if (out.isSandbox !== inn.isSandbox) throw new AccountingError("Không ghép dữ liệu thử nghiệm với dữ liệu thật.", 400);
    evidence = evidenceFor(out, inn);
    if (!prerequisite(evidence)) throw new AccountingError("Hai giao dịch không cùng số tiền nên không thể là cùng một lần chuyển.", 409, { code: "AMOUNT_DIFFERS" });
    if (!isStrong(evidence) && input?.acknowledgeWeak !== true)
      throw new AccountingError("Chỉ trùng số tiền và thời gian, chưa có bằng chứng chắc chắn (như cùng mã tham chiếu). Chỉ ghép nếu bạn đã tự kiểm chứng và xác nhận rõ.", 409, { code: "WEAK_EVIDENCE", evidence });
    status = "CONFIRMED";
    amount = BigInt(out.amount);
  } else amount = BigInt((out ?? inn).amount);
  guardPrivate(actor, [out, inn], !!(out && inn && isStrong(evidence)));
  const id = randomUUID();
  try {
    await tx.$executeRaw`INSERT INTO "AccountingFundingTransfer" ("id","organizationId","outTxId","inTxId","amount","status","evidence","note","createdBy","confirmedBy","confirmedAt") VALUES (${id},${actor.organizationId},${outId},${inId},${amount},${status},${JSON.stringify(evidence)}::jsonb,${note},${actor.id},${status === "CONFIRMED" ? actor.id : null},${status === "CONFIRMED" ? new Date() : null})`;
  } catch (e: any) {
    if (e?.code === "P2010" && e?.meta?.code === "23505") throw new AccountingError("Một trong hai giao dịch vừa được ghép bởi người khác. Tải lại.", 409);
    throw e;
  }
  for (const l of [out, inn]) if (l) await markFunding(tx, actor, l, id);
  await audit(tx, actor, "BANK_FUNDING_CONFIRM", id, { status, amount: amount.toString(), outTxId: outId, inTxId: inId, evidence: evidence.map((e) => e.code), weakAcknowledged: input?.acknowledgeWeak === true });
  return { id, status };
}

/** Attach the missing leg to a transfer that was waiting for verification. */
export async function complete(tx: DB, actor: Actor, id: string, input: any) {
  if (input?.confirm !== true) throw new AccountingError("Cần xác nhận đã kiểm tra.", 400);
  const rows = await tx.$queryRaw<any[]>`SELECT * FROM "AccountingFundingTransfer" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy khoản tiền cấp.", 404);
  const t = rows[0];
  if (t.status !== "PENDING_VERIFICATION") throw new AccountingError("Khoản này đã được xác nhận.", 409);
  const outId = t.outTxId ?? (input?.outTxId ? uuid(input.outTxId) : null);
  const inId = t.inTxId ?? (input?.inTxId ? uuid(input.inTxId) : null);
  if (!outId || !inId) throw new AccountingError("Chọn giao dịch của chân còn thiếu.", 400);
  const out = await lockLine(tx, actor.organizationId, outId), inn = await lockLine(tx, actor.organizationId, inId);
  const newLeg = t.outTxId ? inn : out;
  await free(tx, newLeg);
  if (out.direction !== "OUT" || inn.direction !== "IN" || out.accountId === inn.accountId) throw new AccountingError("Hai chân phải là tiền ra và tiền vào ở hai tài khoản khác nhau.", 400);
  if (out.isSandbox !== inn.isSandbox) throw new AccountingError("Không ghép dữ liệu thử nghiệm với dữ liệu thật.", 400);
  const ev = evidenceFor(out, inn);
  if (!prerequisite(ev)) throw new AccountingError("Hai giao dịch không cùng số tiền.", 409, { code: "AMOUNT_DIFFERS" });
  if (!isStrong(ev) && input?.acknowledgeWeak !== true) throw new AccountingError("Chưa có bằng chứng chắc chắn. Cần xác nhận rõ nếu đã tự kiểm chứng.", 409, { code: "WEAK_EVIDENCE", evidence: ev });
  guardPrivate(actor, [newLeg], isStrong(ev));
  await tx.$executeRaw`UPDATE "AccountingFundingTransfer" SET "outTxId"=${outId},"inTxId"=${inId},"status"='CONFIRMED',"evidence"=${JSON.stringify(ev)}::jsonb,"confirmedBy"=${actor.id},"confirmedAt"=NOW() WHERE "id"=${t.id}`;
  await markFunding(tx, actor, newLeg, t.id);
  await audit(tx, actor, "BANK_FUNDING_CONFIRM", t.id, { status: "CONFIRMED", completedLeg: t.outTxId ? "IN" : "OUT", evidence: ev.map((e) => e.code), weakAcknowledged: input?.acknowledgeWeak === true });
  return { id: t.id, status: "CONFIRMED" };
}

/** Undo a link (legs become free again; the labels stay for a human to review). The audit log keeps the history. */
export async function dissolve(tx: DB, actor: Actor, id: string, input: any) {
  const reason = text(input?.reason, 300);
  const rows = await tx.$queryRaw<any[]>`SELECT * FROM "AccountingFundingTransfer" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy khoản tiền cấp.", 404);
  const t = rows[0];
  await tx.$executeRaw`DELETE FROM "AccountingFundingTransfer" WHERE "id"=${t.id}`;
  await audit(tx, actor, "BANK_FUNDING_REJECT", t.id, { reason, previousStatus: t.status, outTxId: t.outTxId, inTxId: t.inTxId, amount: String(t.amount) });
  return { id: t.id, removed: true };
}

export async function listTransfers(db: DB, org: string, sandbox = false) {
  return db.$queryRaw<any[]>(
    Prisma.sql`SELECT f."id",f."status",f."amount"::text AS amount,f."evidence",f."note",f."createdAt",f."confirmedAt",
      o."reference" AS "outReference",o."occurredAt" AS "outAt",oa."name" AS "outAccount",
      i."reference" AS "inReference",i."occurredAt" AS "inAt",ia."name" AS "inAccount"
      FROM "AccountingFundingTransfer" f
      LEFT JOIN "AccountingBankTransaction" o ON o."id"=f."outTxId" LEFT JOIN "AccountingAccount" oa ON oa."id"=o."accountId"
      LEFT JOIN "AccountingBankTransaction" i ON i."id"=f."inTxId" LEFT JOIN "AccountingAccount" ia ON ia."id"=i."accountId"
      WHERE f."organizationId"=${org} AND COALESCE(o."isSandbox",i."isSandbox")=${sandbox} ORDER BY f."createdAt" DESC LIMIT 100`,
  );
}

/**
 * Cash-flow view built from bank facts only. "Book balance" is deliberately NOT computed: ledger movements are not
 * yet tied to a physical account (planned M2), so any such number would be a guess.
 */
export async function flowSummary(db: DB, org: string, opts: { from: string; to: string; sandbox?: boolean }) {
  const sandbox = opts.sandbox === true;
  const from = date(opts.from), to = date(opts.to);
  const base = Prisma.sql`b."organizationId"=${org} AND b."isSandbox"=${sandbox} AND b."visibility"='SHARED' AND b."date">=${from}::date AND b."date"<=${to}::date`;
  const flowP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='IN'),0)::text AS "inflow",COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='OUT'),0)::text AS "outflow",
      COUNT(*) FILTER (WHERE b."classification"='UNCLASSIFIED' AND b."movementId" IS NULL)::int AS "unclassified",
      COUNT(*) FILTER (WHERE b."movementId" IS NULL AND b."classification" IN ('UNCLASSIFIED','REVENUE','EXPENSE'))::int AS "unmatched",COUNT(*)::int AS "lines"
      FROM "AccountingBankTransaction" b WHERE ${base}`,
  );
  // Privacy: a balance that follows private (HELD) activity would reveal that activity by inference, so a bank balance is only
  // shown for accounts whose provider connection shares EVERYTHING (or that have no connection: statements typed by a person).
  const perAccountP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT a."id" AS "accountId",a."name",a."bookTreatment",COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='IN'),0)::text AS "inflow",COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='OUT'),0)::text AS "outflow",
      (c."id" IS NULL OR c."shareScope"='ALL') AS "balanceShareable",
      CASE WHEN c."id" IS NULL OR c."shareScope"='ALL' THEN (SELECT b2."balanceAfter"::text FROM "AccountingBankTransaction" b2 WHERE b2."accountId"=a."id" AND b2."isSandbox"=${sandbox} AND b2."visibility"='SHARED' AND b2."balanceAfter" IS NOT NULL ORDER BY COALESCE(b2."occurredAt",b2."date"::timestamptz) DESC,b2."id" DESC LIMIT 1) END AS "bankBalance",
      CASE WHEN c."id" IS NULL OR c."shareScope"='ALL' THEN (SELECT COALESCE(b2."occurredAt",b2."date"::timestamptz) FROM "AccountingBankTransaction" b2 WHERE b2."accountId"=a."id" AND b2."isSandbox"=${sandbox} AND b2."visibility"='SHARED' AND b2."balanceAfter" IS NOT NULL ORDER BY COALESCE(b2."occurredAt",b2."date"::timestamptz) DESC,b2."id" DESC LIMIT 1) END AS "bankBalanceAt",
      CASE WHEN c."id" IS NULL THEN 'MANUAL_STATEMENT' WHEN c."environment"='LIVE' THEN 'PROVIDER_LIVE' ELSE 'PROVIDER_SANDBOX' END AS "bankBalanceSource"
      FROM "AccountingAccount" a JOIN "AccountingBankTransaction" b ON b."accountId"=a."id" LEFT JOIN "BankConnection" c ON c."accountId"=a."id" AND c."organizationId"=a."organizationId" AND c."status"<>'REVOKED'
      WHERE ${base} GROUP BY a."id",a."name",a."bookTreatment",c."id",c."shareScope",c."environment" ORDER BY a."name"`,
  );
  // Missing-transaction signal: every reported balance must equal the previous one plus the line's signed amount.
  const gapsP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT "accountId",COUNT(*)::int AS "breaks" FROM (
      SELECT b."accountId",b."balanceAfter",b."amount",b."direction",LAG(b."balanceAfter") OVER (PARTITION BY b."accountId" ORDER BY COALESCE(b."occurredAt",b."date"::timestamptz),b."id") AS prev
      FROM "AccountingBankTransaction" b LEFT JOIN "BankConnection" c ON c."accountId"=b."accountId" AND c."organizationId"=b."organizationId" AND c."status"<>'REVOKED'
      WHERE ${base} AND b."balanceAfter" IS NOT NULL AND (c."id" IS NULL OR c."shareScope"='ALL')) t
      WHERE prev IS NOT NULL AND prev + CASE WHEN "direction"='IN' THEN "amount" ELSE -"amount" END <> "balanceAfter" GROUP BY "accountId"`,
  );
  const qualityP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT COUNT(*) FILTER (WHERE b."verification"='UNVERIFIED')::int AS "unverified",COUNT(*) FILTER (WHERE b."verification"='TEST_EXCLUDED')::int AS "testExcluded"
      FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."visibility"='SHARED' AND b."source"='PROVIDER' AND b."date">=${from}::date AND b."date"<=${to}::date`,
  );
  const fundingP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT COALESCE(SUM(f."amount") FILTER (WHERE f."status"='CONFIRMED'),0)::text AS "funded",COALESCE(SUM(f."amount") FILTER (WHERE f."status"='PENDING_VERIFICATION'),0)::text AS "pending",COUNT(*) FILTER (WHERE f."status"='PENDING_VERIFICATION')::int AS "pendingCount"
      FROM "AccountingFundingTransfer" f LEFT JOIN "AccountingBankTransaction" i ON i."id"=f."inTxId" LEFT JOIN "AccountingBankTransaction" o ON o."id"=f."outTxId"
      WHERE f."organizationId"=${org} AND COALESCE(i."isSandbox",o."isSandbox")=${sandbox} AND COALESCE(i."date",o."date")>=${from}::date AND COALESCE(i."date",o."date")<=${to}::date`,
  );
  // "Spent" counts only money-out on accounts a SUPER_ADMIN has declared as company books, that a person classified as expense or reconciled to a record.
  const spentP = db.$queryRaw<any[]>(
    Prisma.sql`SELECT COALESCE(SUM(b."amount"),0)::text AS "spent",COUNT(*)::int AS "lines" FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId"
      WHERE ${base} AND b."direction"='OUT' AND a."bookTreatment"='COMPANY' AND (b."classification"='EXPENSE' OR b."movementId" IS NOT NULL)`,
  );
  // The reads above are independent and already in flight: one wave of database round trips instead of six.
  const [[flow], perAccount, gaps, [quality], [funding], [spent]] = await Promise.all([flowP, perAccountP, gapsP, qualityP, fundingP, spentP]);
  const gapOf = new Map(gaps.map((g) => [g.accountId, g.breaks]));
  const companyAccounts = perAccount.filter((a) => a.bookTreatment === "COMPANY").length;
  const funded = BigInt(funding.funded);
  const spentAmount = BigInt(spent.spent);
  return {
    range: { from, to },
    sandbox,
    inflow: flow.inflow,
    outflow: flow.outflow,
    lines: flow.lines,
    unclassified: flow.unclassified,
    unmatched: flow.unmatched,
    funding: { funded: funding.funded, pendingVerification: funding.pending, pendingCount: funding.pendingCount },
    spent: companyAccounts ? { amount: spent.spent, lines: spent.lines } : null,
    unsettled: companyAccounts ? (funded - spentAmount).toString() : null,
    unsettledNote: companyAccounts
      ? "Chưa quyết toán = tiền đã cấp (đã xác nhận) trừ tiền đã chi (phân loại chi phí hoặc đã đối soát) trên các tài khoản được khai báo tính vào sổ công ty."
      : "Chưa tính được: chưa có tài khoản nào được SUPER_ADMIN khai báo là tính vào sổ công ty.",
    accounts: perAccount.map((a) => ({ ...a, balanceGaps: gapOf.get(a.accountId) ?? 0 })),
    quality: { unverifiedProviderLines: quality.unverified, testExcludedProviderLines: quality.testExcluded, balanceGaps: [...gapOf.values()].reduce((x: number, y: number) => x + y, 0) },
    bookBalance: { available: false, reason: "Chưa tính số dư theo sổ: các khoản thu/chi trong sổ chưa gắn với tài khoản cụ thể." },
    // A bank balance (reported by the bank) and a book balance (computed from our records) are different things; there is no "difference" to show until the second exists.
    difference: { available: false, reason: "Chưa có số dư theo sổ nên chưa so sánh được với số dư ngân hàng." },
  };
}
