import { Prisma } from "@prisma/client";
import { date, serialize } from "../accounting/rules";
import { flowSummary } from "./funding";
import { listConnections } from "./connections";
import { maskBankRow } from "../accounting/privacy";

/**
 * Read-only views for the accountant and the co-founder (SUPER_ADMIN): what still needs work, the book balance, and who got how much money.
 * Everything here reads ONLY lines that are REAL (not test), proven, and SHARED: a private (HELD) line is invisible here, including its amount.
 * Nothing in this file writes anything or creates any ledger row.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
const STALE_DAYS = 3;
const POSTABLE = ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE"];
/** A line the screens may show: real, proven (provider API or typed from a statement), shared. */
const SHOWN = Prisma.sql`b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')`;

// ruleId / rulePattern (đợt 5): which saved rule labelled the line, so the screen can say so and offer the one-press undo
const LINE_COLS = Prisma.sql`b."id",b."date",b."direction",b."amount"::text AS amount,b."reference",b."description",b."classification",b."verification",b."accountId",a."name" AS "accountName",a."holderType",a."bookTreatment",b."classifiedByRuleId" AS "ruleId",r."pattern" AS "rulePattern"`;
const lineFrom = Prisma.sql`FROM "AccountingBankTransaction" b LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId" LEFT JOIN "AccountingBankRule" r ON r."id"=b."classifiedByRuleId" AND r."organizationId"=b."organizationId"`;

/** Work still to do, in the order a person would do it. Counts are exact; each list shows the 20 oldest. */
export async function worklist(db: DB, org: string, opts: { accountId?: string | null; role?: string | null } = {}) {
  const acct = opts.accountId ?? null;
  const scope = Prisma.sql`b."organizationId"=${org} AND ${SHOWN} AND (${acct}::text IS NULL OR b."accountId"=${acct})`;
  // All reads below are independent: they are sent together (one wave of database round trips instead of ten).
  const bucket = async (where: Prisma.Sql) => {
    const [[t], items] = await Promise.all([
      db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n,COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='IN'),0)::text AS "in",COALESCE(SUM(b."amount") FILTER (WHERE b."direction"='OUT'),0)::text AS "out" ${lineFrom} WHERE ${scope} AND ${where}`),
      db.$queryRaw<any[]>(Prisma.sql`SELECT ${LINE_COLS} ${lineFrom} WHERE ${scope} AND ${where} ORDER BY b."date" ASC,b."id" LIMIT 20`),
    ]);
    return { count: t.n, in: t.in, out: t.out, items: items.map((l: any) => maskBankRow(l, opts.role)) };
  };
  // Records the accountant booked as bank payments that never showed up on a statement/feed (older than STALE_DAYS): possible missing line or wrong record.
  const [unclassified, classifiedNotBooked, funding, internal, missingOnBank, [missingCount]] = await Promise.all([
  bucket(Prisma.sql`b."movementId" IS NULL AND b."classification"='UNCLASSIFIED'`),
  bucket(Prisma.sql`b."movementId" IS NULL AND b."classification" IN ('REVENUE','EXPENSE','PURCHASE','ADVANCE','ADVANCE_RETURN')`),
  bucket(Prisma.sql`b."classification"='FUNDING'`),
  bucket(Prisma.sql`b."classification"='INTERNAL_TRANSFER'`),
  db.$queryRaw<any[]>`SELECT m."id",m."entryId",m."amount"::text AS amount,m."direction",m."reference",m."date",e."title",e."party"
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED' AND (${acct}::text IS NULL OR m."accountId"=${acct})
      AND m."date" < (CURRENT_DATE - ${STALE_DAYS}::int)
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id")
      AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
    ORDER BY m."date" ASC LIMIT 20`,
  db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED' AND (${acct}::text IS NULL OR m."accountId"=${acct}) AND m."date" < (CURRENT_DATE - ${STALE_DAYS}::int)
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id") AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")`,
  ]);
  return serialize({ unclassified, classifiedNotBooked, funding, internalTransfers: internal, recordsMissingOnBank: { count: missingCount.n, items: missingOnBank, staleAfterDays: STALE_DAYS } });
}

/**
 * Book balance = opening balance + money moved through the account according to OUR records. It is NOT the bank's balance and is never
 * called that. It is only produced when the data is complete; otherwise the reasons are listed and no number is invented.
 */
export async function bookBalances(db: DB, org: string) {
  // Independent reads are sent together; accounts are computed concurrently and returned in the same (name) order.
  const [accounts, [orphans]] = await Promise.all([
    db.$queryRaw<any[]>`SELECT a."id",a."name",a."bookTreatment",a."openingBalance"::text AS opening,a."openingDate"::text AS "openingDate" FROM "AccountingAccount" a WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."isActive"=TRUE AND a."bookTreatment"='COMPANY' ORDER BY a."name"`,
    db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."accountId" IS NULL AND m."kind"<>'REVERSAL' AND e."status"='APPROVED'`,
  ]);
  return Promise.all(accounts.map(async (a: any) => {
    const blockers: { code: string; count?: number; message: string }[] = [];
    if (a.opening === null || a.openingDate === null) blockers.push({ code: "NO_OPENING", message: "Chưa có số dư đầu kỳ và ngày bắt đầu theo dõi của tài khoản này." });
    if (orphans.n) blockers.push({ code: "MOVEMENTS_WITHOUT_ACCOUNT", count: orphans.n, message: `${orphans.n} khoản thu/chi qua ngân hàng chưa gắn với tài khoản nào nên chưa biết thuộc tài khoản nào.` });
    let net = BigInt(0), funding = BigInt(0), transfer = BigInt(0);
    if (a.openingDate) {
      const [[m], [l], [open], [early], [personal]] = await Promise.all([db.$queryRaw<any[]>`SELECT COALESCE(SUM(CASE WHEN m."direction"='IN' THEN m."amount" ELSE -m."amount" END),0)::text AS net
        FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId"
        WHERE m."organizationId"=${org} AND COALESCE(m."accountId",o."accountId")=${a.id} AND COALESCE(o."date",m."date")>=${a.openingDate}::date`,
      // money a person labelled as co-founder funding or internal transfer is a bank fact that moved this account's balance but is not income/expense
      db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(SUM(b."amount") FILTER (WHERE b."classification"='FUNDING' AND b."direction"='IN'),0)::text AS funding,
          COALESCE(SUM(CASE WHEN b."direction"='IN' THEN b."amount" ELSE -b."amount" END) FILTER (WHERE b."classification"='INTERNAL_TRANSFER'),0)::text AS transfer
        FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND ${SHOWN} AND b."movementId" IS NULL AND b."date">=${a.openingDate}::date`),
      db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND ${SHOWN} AND b."movementId" IS NULL AND b."date">=${a.openingDate}::date AND b."classification" IN ('UNCLASSIFIED','REVENUE','EXPENSE','PURCHASE','ADVANCE','ADVANCE_RETURN')`),
      db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND b."visibility"='HELD' AND b."date">=${a.openingDate}::date`),
      // a PERSONAL line moved the bank balance but never enters the company books, so the book cannot match the bank while one exists
      db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND ${SHOWN} AND b."movementId" IS NULL AND b."date">=${a.openingDate}::date AND b."classification"='PERSONAL'`)]);
      net = BigInt(m.net);
      funding = BigInt(l.funding); transfer = BigInt(l.transfer);
      if (open.n) blockers.push({ code: "LINES_NOT_BOOKED", count: open.n, message: `${open.n} giao dịch ngân hàng của tài khoản này chưa phân loại hoặc chưa ghi sổ.` });
      if (early.n) blockers.push({ code: "PRIVATE_LINES", message: "Tài khoản có giao dịch đang giữ kín nên sổ không thể đầy đủ." }); // no count: a count would reveal private activity
      if (personal.n) blockers.push({ code: "PERSONAL_LINES", message: "Tài khoản có khoản riêng của chủ làm đổi số dư ngân hàng nhưng không vào sổ công ty nên chưa tính được số dư theo sổ." }); // no count, same reason
    }
    const complete = blockers.length === 0;
    return {
      accountId: a.id,
      name: a.name,
      openingBalance: a.opening,
      openingDate: a.openingDate,
      complete,
      bookBalance: complete ? (BigInt(a.opening) + net + funding + transfer).toString() : null,
      blockers,
      label: "Số dư theo sổ (tính từ hồ sơ trong Tracking). Không phải số dư thực tế tại ngân hàng.",
    };
  }));
}

const bigSum = (xs: string[]) => xs.reduce((n, x) => n + BigInt(x), BigInt(0)).toString();

/**
 * One screen for the co-founder: how much money was given, how much the accountant spent and on what, what is still unexplained, what needs
 * attention, and how fresh the bank data is. Every number comes from shared, real, proven lines only.
 */
export async function cofounderSummary(db: DB, org: string, opts: { from: string; to: string; now?: Date }) {
  const from = date(opts.from), to = date(opts.to);
  const flowP = flowSummary(db, org, { from, to, sandbox: false });
  const range = Prisma.sql`b."organizationId"=${org} AND ${SHOWN} AND b."date">=${from}::date AND b."date"<=${to}::date`;
  const company = Prisma.sql`EXISTS (SELECT 1 FROM "AccountingAccount" a WHERE a."id"=b."accountId" AND a."organizationId"=b."organizationId" AND a."bookTreatment"='COMPANY')`;

  const fundedP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(SUM(b."amount"),0)::text AS amount,COUNT(*)::int AS lines FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='IN' AND ${company} AND b."classification"='FUNDING'`);
  const spentRowsP = db.$queryRaw<any[]>(Prisma.sql`SELECT b."classification",COUNT(*)::int AS lines,COALESCE(SUM(b."amount"),0)::text AS amount,COUNT(*) FILTER (WHERE b."movementId" IS NOT NULL)::int AS booked
    FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification" IN ('EXPENSE','PURCHASE','ADVANCE') GROUP BY b."classification"`);
  const unclassOutP = db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS lines,COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification"='UNCLASSIFIED'`);
  const unclassInP = db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS lines,COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='IN' AND ${company} AND b."classification"='UNCLASSIFIED'`);

  // Who and what: the record's own party/category when the line is booked, otherwise the label only (never a guess).
  const byPartyP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(NULLIF(e."party",''),'Chưa gán đối tượng') AS party,COUNT(*)::int AS lines,SUM(b."amount")::text AS amount
    FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
    WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification" IN ('EXPENSE','PURCHASE','ADVANCE') GROUP BY 1 ORDER BY SUM(b."amount") DESC LIMIT 20`);
  const byPurposeP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(e."category",CASE b."classification" WHEN 'PURCHASE' THEN 'Mua hàng' WHEN 'ADVANCE' THEN 'Tạm ứng' ELSE 'Chi phí (chưa ghi sổ)' END) AS purpose,b."classification",COUNT(*)::int AS lines,SUM(b."amount")::text AS amount
    FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
    WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification" IN ('EXPENSE','PURCHASE','ADVANCE') GROUP BY 1,2 ORDER BY SUM(b."amount") DESC LIMIT 30`);

  // Advances: paid out but not an expense until settled. Outstanding = paid - returned - settled-as-expense, over advance records created from these lines.
  const advP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(SUM(t.paid),0)::text AS paid,COALESCE(SUM(t.returned),0)::text AS returned,COALESCE(SUM(t.expensed),0)::text AS expensed FROM (
      SELECT e."id",
        COALESCE((SELECT SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END) FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0) AS paid,
        COALESCE((SELECT SUM(CASE WHEN m."kind"='ADVANCE_RETURN' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='ADVANCE_RETURN' THEN -m."amount" ELSE 0 END) FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0) AS returned,
        COALESCE((SELECT SUM(s."amount") FROM "AccountingSettlement" s WHERE s."entryId"=e."id" AND s."organizationId"=e."organizationId" AND s."kind"='EXPENSE' AND s."status"='RECORDED'),0) AS expensed
      FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."kind"='ADVANCE' AND e."status"='APPROVED' AND e."createdFromBankTxId" IN (SELECT b."id" FROM "AccountingBankTransaction" b WHERE ${range})) t`);
  // An advance that left the account but has no record yet (classified only) is still money out and still unexplained: count it, and say it is not booked.
  const advUnbookedP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(SUM(b."amount"),0)::text AS amount,COUNT(*)::int AS lines FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification"='ADVANCE' AND b."movementId" IS NULL`);
  // Money that left the company accounts for something other than a move between its own accounts (internal transfers stay inside the company).
  const outAllP = db.$queryRaw<any[]>(Prisma.sql`SELECT COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b WHERE ${range} AND b."direction"='OUT' AND ${company} AND b."classification" IN ('EXPENSE','PURCHASE','ADVANCE','UNCLASSIFIED')`);

  // Pipeline: the five different things a bank line can be. They are NOT the same and are never merged into one "done".
  const pipeP = db.$queryRaw<any[]>(Prisma.sql`SELECT
      COUNT(*) FILTER (WHERE b."verification"='VERIFIED')::int AS "verified",COUNT(*) FILTER (WHERE b."verification"='MANUAL')::int AS "typed",
      COUNT(*) FILTER (WHERE b."classification"='UNCLASSIFIED' AND b."movementId" IS NULL)::int AS "unclassified",
      COUNT(*) FILTER (WHERE b."classification" IN ('REVENUE','EXPENSE','PURCHASE','ADVANCE') AND b."movementId" IS NULL)::int AS "classified",
      COUNT(*) FILTER (WHERE b."classification"='FUNDING')::int AS "funding",COUNT(*) FILTER (WHERE b."classification"='INTERNAL_TRANSFER')::int AS "internalTransfer",
      COUNT(*) FILTER (WHERE b."movementId" IS NOT NULL)::int AS "reconciled",
      COUNT(*) FILTER (WHERE b."movementId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=b."movementId"))::int AS "booked",
      COUNT(*)::int AS "total" FROM "AccountingBankTransaction" b WHERE ${range} AND ${company}`);

  // Things needing attention, as of NOW (not limited to the date range): a gap does not disappear because the range moved.
  const staleLinesP = db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n,COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND ${SHOWN} AND b."movementId" IS NULL AND b."classification" IN ('REVENUE','EXPENSE','PURCHASE','ADVANCE') AND b."date"<(CURRENT_DATE-${STALE_DAYS}::int)`);
  const oldUnclassP = db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n,COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND ${SHOWN} AND b."movementId" IS NULL AND b."classification"='UNCLASSIFIED' AND b."direction"='OUT' AND b."date"<(CURRENT_DATE-${STALE_DAYS}::int)`);
  const missingP = db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n,COALESCE(SUM(m."amount"),0)::text AS amount FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED' AND m."date"<(CURRENT_DATE-${STALE_DAYS}::int)
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id") AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")`;
  const conflictsP = db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM "BankWebhookInbox" i JOIN "BankConnection" c ON c."id"=i."connectionId" WHERE i."organizationId"=${org} AND i."status"='CONFLICT' AND c."shareScope"='ALL'`;


  // Every read above is independent and already in flight: wait for all of them together (one wave of round trips).
  const [flow, [funded], spentRows, [unclassOut], [unclassIn], byParty, byPurpose, [adv], [advUnbooked], [outAll], [pipe], [staleLines], [oldUnclass], [missing], [conflicts], connectionRows, balances] = await Promise.all([flowP, fundedP, spentRowsP, unclassOutP, unclassInP, byPartyP, byPurposeP, advP, advUnbookedP, outAllP, pipeP, staleLinesP, oldUnclassP, missingP, conflictsP, listConnections(db, org), bookBalances(db, org)]);
  const by = (k: string) => spentRows.find((r) => r.classification === k) ?? { lines: 0, amount: "0", booked: 0 };
  const advBooked = BigInt(adv.paid) - BigInt(adv.returned) - BigInt(adv.expensed);
  const advancesOutstanding = (advBooked + BigInt(advUnbooked.amount)).toString();
  const finalSpend = (BigInt(by("EXPENSE").amount) + BigInt(by("PURCHASE").amount) + BigInt(adv.expensed)).toString();
  const hasCompany = flow.spent !== null;
  const fundedAmount = BigInt(funded.amount);
  const discrepancies: { code: string; count: number; amount?: string; message: string }[] = [];
  if (staleLines.n) discrepancies.push({ code: "CLASSIFIED_NOT_BOOKED", count: staleLines.n, amount: staleLines.amount, message: "Đã phân loại thu/chi nhưng quá 3 ngày chưa ghi sổ hoặc chưa đối soát với hồ sơ." });
  if (oldUnclass.n) discrepancies.push({ code: "OUT_UNCLASSIFIED_OLD", count: oldUnclass.n, amount: oldUnclass.amount, message: "Tiền ra quá 3 ngày vẫn chưa được phân loại: chưa biết đã chi vào việc gì." });
  if (missing.n) discrepancies.push({ code: "RECORD_NOT_ON_BANK", count: missing.n, amount: missing.amount, message: "Hồ sơ ghi là đã chuyển khoản nhưng quá 3 ngày chưa thấy giao dịch ngân hàng tương ứng." });
  if (conflicts.n) discrepancies.push({ code: "PROVIDER_CONFLICT", count: conflicts.n, message: "Có giao dịch từ nhà cung cấp trùng mã nhưng khác nội dung so với dữ liệu đã có." });
  if (flow.quality.unverifiedProviderLines) discrepancies.push({ code: "UNVERIFIED_LINES", count: flow.quality.unverifiedProviderLines, message: "Có giao dịch nhận được nhưng nhà cung cấp chưa xác nhận: chưa được tính vào số liệu." });
  if (flow.quality.balanceGaps) discrepancies.push({ code: "BALANCE_GAP", count: flow.quality.balanceGaps, message: "Số dư sau giao dịch không liền mạch: có thể thiếu giao dịch." });
  if (flow.funding.pendingCount) discrepancies.push({ code: "FUNDING_PENDING", count: flow.funding.pendingCount, amount: flow.funding.pendingVerification, message: "Tiền nạp đang chờ xác minh với chân bên kia." });
  const connections = connectionRows.map((c: any) => ({
    id: c.id, accountName: c.accountName, provider: c.provider, environment: c.environment, status: c.status, state: c.health.state, verified: c.health.verified, sync: c.health.sync, alerts: c.health.alerts.map((a: any) => ({ code: a.code, level: a.level })),
  }));
  return serialize({
    range: { from, to },
    funded: { amount: funded.amount, lines: funded.lines, pendingVerification: flow.funding.pendingVerification },
    spent: hasCompany ? {
      total: bigSum([by("EXPENSE").amount, by("PURCHASE").amount, by("ADVANCE").amount]),
      expense: by("EXPENSE"), purchase: by("PURCHASE"), advance: by("ADVANCE"),
      note: "Chỉ tính tiền ra của tài khoản đã được SUPER_ADMIN xác định là tính vào sổ công ty. Tạm ứng là tiền đã đưa ra nhưng chưa là chi phí cho đến khi quyết toán.",
    } : null,
    byParty, byPurpose,
    unclassified: { out: unclassOut, in: unclassIn },
    // "Remaining" and "unsettled" are DIFFERENT: remaining = given - everything that left; unsettled = given - what has been explained (final expense).
    remaining: hasCompany ? {
      amount: (fundedAmount - BigInt(outAll.amount)).toString(),
      totalOut: outAll.amount,
      explanation: "Tiền nạp còn lại = tiền đã nạp trừ toàn bộ tiền ra khỏi tài khoản công ty (chi phí, mua hàng, tạm ứng và tiền ra chưa phân loại). Chuyển nội bộ không tính vì tiền vẫn ở trong công ty.",
    } : { amount: null, reason: "Chưa tính được: chưa có tài khoản nào được SUPER_ADMIN xác định là tính vào sổ công ty." },
    unsettled: hasCompany ? {
      amount: (fundedAmount - BigInt(finalSpend)).toString(),
      finalSpend,
      advancesOutstanding,
      advancesBooked: advBooked.toString(),
      advancesNotBooked: advUnbooked.amount,
      // whatever else sits between the two measures (for example cash returned by a person who held an advance), so the parts always add up
      other: (fundedAmount - BigInt(finalSpend) - (fundedAmount - BigInt(outAll.amount)) - BigInt(advancesOutstanding) - BigInt(unclassOut.amount)).toString(),
      unclassifiedOut: unclassOut.amount,
      explanation: "Còn chưa quyết toán = tiền đã nạp trừ chi phí và mua hàng đã phân loại và phần tạm ứng đã quyết toán thành chi phí. Trong số này có thể gồm tiền còn giữ, tạm ứng chưa quyết toán và tiền ra chưa phân loại.",
    } : { amount: null, reason: "Chưa tính được: chưa có tài khoản nào được SUPER_ADMIN xác định là tính vào sổ công ty." },
    pipeline: pipe,
    discrepancies,
    sync: connections,
    bookBalances: balances,
    bankBalances: flow.accounts.map((a: any) => ({ accountId: a.accountId, name: a.name, bankBalance: a.balanceShareable ? a.bankBalance : null, bankBalanceAt: a.balanceShareable ? a.bankBalanceAt : null, bankBalanceSource: a.bankBalanceSource, shareable: a.balanceShareable })),
    notes: [
      "Số liệu chỉ gồm giao dịch thật đã được xác minh và được chủ tài khoản cho phép chia sẻ. Giao dịch giữ kín và dữ liệu thử nghiệm không có trong đây.",
      "Số dư theo sổ tính từ hồ sơ trong Tracking, khác số dư thực tế tại ngân hàng.",
    ],
  });
}
