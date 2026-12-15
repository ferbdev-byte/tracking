import { Prisma } from "@prisma/client";
import { date, serialize } from "../accounting/rules";
import { maskBankRow } from "../accounting/privacy";
import { stateOf } from "../accounting/bankFeed";

/**
 * ONE place that computes the money figures (spec 34, section 2). Web, mobile and notifications read these numbers and nothing else.
 *
 *   S1 money given (confirmed funding)          S7 difference = S5 − (S4 + S6), must be 0
 *   S2 company money paid out (by group)        S8 final expense (advances count only once settled)
 *   S3 company money received back              S9 advances still outstanding
 *   S4 company money held = company opening + S1 + S3 − S2 (± internal transfers)
 *   S5 bank balance (last statement line)       S10 recorded but not yet on a statement
 *   S6 personal money on the account            S11 expected after S10 = S4 − S10.out + S10.in
 *
 * Rules: read-only; facts come from bank lines (real, proven, shared); a figure that cannot be computed is null WITH the reasons,
 * never a guess. The accountant's account is a personal account, so the bank balance is never used as "company money".
 * Settling an advance with receipts moves no money: it changes S8/S9 only, never S2.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw">;
const SHOWN = Prisma.sql`b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')`;

// Labels. ADVANCE_RETURN, RETURN_TO_FUNDER and PERSONAL are understood here already; the database accepts them only after gate 3.
const COMPANY_IN = ["FUNDING", "REVENUE", "ADVANCE_RETURN"];
const COMPANY_OUT = ["EXPENSE", "PURCHASE", "ADVANCE", "RETURN_TO_FUNDER"];
const PERSONAL = "PERSONAL";
const TRANSFER = "INTERNAL_TRANSFER";

export const GROUP_LABELS: Record<string, string> = {
  PURCHASE: "Mua hàng",
  EXPENSE: "Chi phí vận hành",
  DEBT: "Trả nợ nhà cung cấp",
  PAYROLL: "Lương",
  ADVANCE: "Tạm ứng",
  RETURN_TO_FUNDER: "Hoàn trả người nạp",
  REVENUE: "Doanh thu",
  ADVANCE_RETURN: "Thu hồi tạm ứng",
  FUNDING: "Tiền nạp",
};
const LINE_LABELS: Record<string, string> = {
  UNCLASSIFIED: "Chưa phân loại", FUNDING: "Tiền nạp", REVENUE: "Doanh thu", EXPENSE: "Chi phí vận hành", PURCHASE: "Mua hàng",
  ADVANCE: "Tạm ứng", INTERNAL_TRANSFER: "Chuyển nội bộ", ADVANCE_RETURN: "Thu hồi tạm ứng", RETURN_TO_FUNDER: "Hoàn trả người nạp", PERSONAL: "Khoản riêng",
};

type Blocker = { code: string; message: string; count?: number; firstDate?: string };
export type Line = { id: string; date: string; at: string; direction: "IN" | "OUT"; amount: bigint; classification: string; movementId: string | null; balanceAfter: bigint | null; reference: string; description: string; held: boolean; entryKind: string | null; movementKind?: string | null; verification?: string; classifiedByRuleId?: string | null };

const big = (s: unknown) => BigInt(String(s ?? "0"));
const str = (n: bigint | null) => (n === null ? null : n.toString());
const fmtDay = (d: string) => d.split("-").reverse().join("/");
const prevDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

/** Signed effect of one line on company money and on personal money. null = the line is not explained yet. */
export function effect(l: Line): { company: bigint; personal: bigint } | null {
  const s = l.direction === "IN" ? l.amount : -l.amount;
  if (l.held) return null;
  // A line matched to a company record is company business even if nobody picked a label (the record says what it is).
  if (l.classification === "UNCLASSIFIED") return l.movementId ? { company: s, personal: BigInt(0) } : null;
  if (l.classification === PERSONAL) return { company: BigInt(0), personal: s };
  if (l.classification === TRANSFER) return { company: s, personal: BigInt(0) };
  if (l.direction === "IN" && COMPANY_IN.includes(l.classification)) return { company: s, personal: BigInt(0) };
  if (l.direction === "OUT" && COMPANY_OUT.includes(l.classification)) return { company: s, personal: BigInt(0) };
  return null; // a label that does not fit the direction: treat as not explained
}

/** Which money-out group a line belongs to: a matched record's kind is more precise than the bank label. */
export function outGroup(l: Line): string {
  if (l.entryKind === "PAYROLL") return "PAYROLL";
  if (l.entryKind === "PAYABLE") return "DEBT";
  if (l.classification === "UNCLASSIFIED") return l.entryKind === "ADVANCE" ? "ADVANCE" : "EXPENSE";
  return l.classification;
}
/** Company money that left / came back, by the line's label or, for a matched unlabelled line, by its record. */
export const isCompanyOut = (l: Line) => l.direction === "OUT" && (COMPANY_OUT.includes(l.classification) || (l.classification === "UNCLASSIFIED" && !!l.movementId));
const isCompanyBack = (l: Line) => l.direction === "IN" && (["REVENUE", "ADVANCE_RETURN"].includes(l.classification) || (l.classification === "UNCLASSIFIED" && !!l.movementId && l.entryKind !== "TRANSFER_IN"));
const isRefund = (l: Line) => l.direction === "IN" && (l.classification === "ADVANCE_RETURN" || (l.classification === "UNCLASSIFIED" && l.movementKind === "ADVANCE_RETURN"));
const SUSPECT_DAYS = 10;
type Anomaly = { code: string; message: string; amount?: string; count?: number; since?: string };

const signed = (l: Line) => (l.direction === "IN" ? l.amount : -l.amount);
/**
 * Lines typed from one statement share a date and an insertion time, so their order inside a day is unknown. Inside each day, put them in
 * the order the bank's running balance proves (each balance = previous + this line); a line that fits nowhere keeps its place and will
 * show up as a break in the balance chain.
 */
export function chainOrder(lines: Line[], opening: bigint | null): Line[] {
  const out: Line[] = [];
  let p = opening;
  for (let i = 0; i < lines.length;) {
    let j = i; while (j < lines.length && lines[j].date === lines[i].date) j++;
    const rest = lines.slice(i, j);
    while (rest.length) {
      let k = p === null ? -1 : rest.findIndex((l) => l.balanceAfter !== null && p! + signed(l) === l.balanceAfter);
      if (k < 0 && p === null) {
        // no known starting point: start with the line no other line of the day leads into
        k = rest.findIndex((l) => l.balanceAfter !== null && !rest.some((m) => m !== l && m.balanceAfter !== null && m.balanceAfter + signed(l) === l.balanceAfter));
      }
      if (k < 0) k = 0;
      const l = rest.splice(k, 1)[0];
      out.push(l);
      p = l.balanceAfter !== null ? l.balanceAfter : p === null ? null : p + signed(l);
    }
    i = j;
  }
  return out;
}

/** Monday of the (Vietnam-calendar) week of day d, and that week's Sunday. */
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const weekOf = (d: string) => { const from = addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7)); return { from, to: addDays(from, 6) }; };
const WEEKS = 8;
const WEEK_ITEMS = 20;
type Orphan = { id: string; entryId: string; direction: "IN" | "OUT"; amount: string; date: string; title: string | null; party: string | null };

/**
 * Đối chiếu tuần (owner, 07/11/2026): "số dư ACB đầu tuần + tiền vào đã ghi sổ − tiền ra đã ghi sổ = số dư phải có", compared with
 * the balance ACB reports at the end of the week; when they differ, the movements that have no record (and the bank records that no
 * movement shows) are listed. "Ghi sổ" = the line is settled in Biến động ACB (it has its record, or it is funding / a transfer /
 * labelled), the same rule as the feed's DONE. Balances are the bank's; a line without one carries the balance forward by its amount.
 * Pure: the caller passes the account's visible lines in balance-chain order and its unmatched bank records.
 */
export function weeklyChecks(lines: Line[], opts: { today: string; opening: bigint | null; openingDate: string | null; orphans: Orphan[]; gapDays: Set<string>; role?: string | null; holderType?: string | null }) {
  const sgn = (l: Line) => (l.direction === "IN" ? l.amount : -l.amount);
  const firstDay = [lines[0]?.date, opts.openingDate, opts.orphans[0]?.date].filter(Boolean).sort()[0] as string | undefined;
  if (!firstDay) return [];
  const weeks: any[] = [];
  for (let i = 0, w = weekOf(opts.today); i < WEEKS && w.to >= firstDay; i++, w = weekOf(addDays(w.from, -1))) {
    const before = lines.filter((l) => l.date < w.from);
    const inWeek = lines.filter((l) => l.date >= w.from && l.date <= w.to);
    // Start: the bank's last reported balance before the week, carried forward by later lines; else the declared opening; else
    // worked back from the first balance the bank reports inside the week.
    let start: bigint | null = null;
    const lastBal = before.map((l) => l.balanceAfter !== null).lastIndexOf(true);
    if (lastBal >= 0) start = before.slice(lastBal + 1).reduce((n, l) => n + sgn(l), before[lastBal].balanceAfter!);
    else if (opts.opening !== null && opts.openingDate && opts.openingDate <= w.from) start = before.reduce((n, l) => n + sgn(l), opts.opening);
    else {
      const k = inWeek.findIndex((l) => l.balanceAfter !== null);
      if (k >= 0 && !before.length) start = inWeek.slice(0, k + 1).reduce((n, l) => n - sgn(l), inWeek[k].balanceAfter!);
    }
    const endBal = inWeek.map((l) => l.balanceAfter !== null).lastIndexOf(true);
    const end = endBal >= 0 ? inWeek.slice(endBal + 1).reduce((n, l) => n + sgn(l), inWeek[endBal].balanceAfter!) : start === null ? null : inWeek.reduce((n, l) => n + sgn(l), start);
    const done = inWeek.filter((l) => stateOf(l) === "DONE");
    const open = inWeek.filter((l) => stateOf(l) !== "DONE");
    const orphans = opts.orphans.filter((m) => m.date >= w.from && m.date <= w.to);
    const total = (ls: { direction: string; amount: bigint | string }[], dir: string) => ls.filter((l) => l.direction === dir).reduce((n, l) => n + BigInt(l.amount), BigInt(0));
    const recordedIn = total(done, "IN") + total(orphans, "IN"), recordedOut = total(done, "OUT") + total(orphans, "OUT");
    const expected = start === null ? null : start + recordedIn - recordedOut;
    const difference = expected === null || end === null ? null : end - expected;
    const gap = inWeek.some((l) => opts.gapDays.has(l.date));
    weeks.push({
      from: w.from, to: w.to, lines: inWeek.length,
      start: str(start), recordedIn: recordedIn.toString(), recordedOut: recordedOut.toString(), expected: str(expected),
      end: str(end), endReported: endBal >= 0 && endBal === inWeek.length - 1, difference: str(difference), gap,
      state: difference === null ? "UNKNOWN" : difference !== BigInt(0) || gap ? "MISMATCH" : open.length || orphans.length ? "OPEN" : "MATCH",
      reason: start === null ? "Chưa biết số dư đầu tuần: ngân hàng chưa báo số dư và chưa khai số dư đầu ngày D." : end === null ? "Chưa biết số dư cuối tuần." : null,
      unrecorded: {
        count: open.length, in: total(open, "IN").toString(), out: total(open, "OUT").toString(),
        items: open.slice(0, WEEK_ITEMS).map((l) => {
          const shown = maskBankRow({ holderType: opts.holderType, classification: l.classification, description: l.description, reference: l.reference }, opts.role);
          return { id: l.id, date: l.date, direction: l.direction, amount: l.amount.toString(), description: shown.description, masked: shown.masked, machine: stateOf(l) === "MACHINE" };
        }),
      },
      orphans: { count: orphans.length, items: orphans.slice(0, WEEK_ITEMS).map((m) => ({ entryId: m.entryId, date: m.date, direction: m.direction, amount: m.amount, title: m.title, party: m.party })) },
    });
  }
  return weeks;
}

export async function moneyMetrics(db: DB, org: string, opts: { from?: string | null; to?: string | null; role?: string | null } = {}) {
  const accounts = await db.$queryRaw<any[]>`SELECT a."id",a."name",a."accountLast4" AS "last4",a."holderType",a."bookTreatment",a."openingBalance"::text AS opening,a."companyOpeningBalance"::text AS "companyOpening",a."openingDate"::text AS "openingDate",
      (SELECT c."shareScope" FROM "BankConnection" c WHERE c."accountId"=a."id" AND c."organizationId"=a."organizationId" AND c."status"<>'REVOKED' LIMIT 1) AS "shareScope",
      (SELECT MAX(i."createdAt") FROM "AccountingBankImport" i WHERE i."accountId"=a."id" AND i."organizationId"=a."organizationId") AS "lastImportAt"
    FROM "AccountingAccount" a WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."isActive"=TRUE AND a."bookTreatment" IN ('COMPANY','FUNDING_SOURCE') ORDER BY a."name"`;
  const company = accounts.filter((a) => a.bookTreatment === "COMPANY");
  const funders = accounts.filter((a) => a.bookTreatment === "FUNDING_SOURCE").map((a) => ({ id: a.id, name: a.name, last4: a.last4 }));
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const earliestOpening = company.map((a) => a.openingDate).filter(Boolean).sort()[0] ?? null;
  const from = opts.from ? date(opts.from) : earliestOpening ?? "2020-01-01";
  const to = opts.to ? date(opts.to) : today;

  const [fundingPending, s10Rows, advRows, advUnbooked, settledRows, orphanMov] = await Promise.all([
    db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n,COALESCE(SUM(f."amount"),0)::text AS amount FROM "AccountingFundingTransfer" f WHERE f."organizationId"=${org} AND f."status"='PENDING_VERIFICATION'`,
    // S10: bank payments/receipts recorded in the books that no statement line has confirmed yet (company accounts, or no account at all)
    db.$queryRaw<any[]>`SELECT m."id",m."direction",m."amount"::text AS amount,m."date"::text AS date,m."accountId",e."title",e."party",e."id" AS "entryId"
      FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
      WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED'
        AND (m."accountId" IS NULL OR m."accountId" IN (SELECT "id" FROM "AccountingAccount" WHERE "organizationId"=${org} AND "bookTreatment"='COMPANY'))
        AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")
        AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
      ORDER BY m."date" ASC,m."id" LIMIT 200`,
    // S9: advance records (booked) — paid − returned − settled as expense, per person
    db.$queryRaw<any[]>`SELECT e."id",COALESCE(NULLIF(e."party",''),e."title") AS who,e."date"::text AS date,
        COALESCE((SELECT SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END) FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0)::text AS paid,
        COALESCE((SELECT SUM(CASE WHEN m."kind"='ADVANCE_RETURN' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='ADVANCE_RETURN' THEN -m."amount" ELSE 0 END) FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId"),0)::text AS returned,
        COALESCE((SELECT SUM(s."amount") FROM "AccountingSettlement" s WHERE s."entryId"=e."id" AND s."organizationId"=e."organizationId" AND s."kind"='EXPENSE' AND s."status"='RECORDED'),0)::text AS expensed
      FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."kind"='ADVANCE' AND e."status"='APPROVED'`,
    db.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS n,COALESCE(SUM(b."amount"),0)::text AS amount FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
      WHERE b."organizationId"=${org} AND ${SHOWN} AND a."bookTreatment"='COMPANY' AND b."direction"='OUT' AND b."classification"='ADVANCE' AND b."movementId" IS NULL`),
    // S8 part: advances settled with receipts inside the period (no money moves when this happens)
    db.$queryRaw<any[]>`SELECT COALESCE(SUM(s."amount"),0)::text AS amount,COUNT(*)::int AS n FROM "AccountingSettlement" s JOIN "AccountingEntry" e ON e."id"=s."entryId" AND e."organizationId"=s."organizationId"
      WHERE s."organizationId"=${org} AND s."kind"='EXPENSE' AND s."status"='RECORDED' AND e."status"='APPROVED' AND s."date">=${from}::date AND s."date"<=${to}::date`,
    db.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."accountId" IS NULL AND m."kind"<>'REVERSAL' AND e."status"='APPROVED'`,
  ]);

  // ---- per company account: S4, S5, S6, S7, the checks, and the day-by-day reconciliation history ----
  // D = the START of the opening date (Vietnam calendar date). The opening balance is the bank balance just before the first
  // line dated D; every line dated D or later counts once, every line dated before D is already inside the opening balance.
  const perAccount = await Promise.all(company.map(async (a: any) => {
    const since = a.openingDate ?? from;
    const [rows, beforeD] = await Promise.all([
      db.$queryRaw<any[]>(Prisma.sql`SELECT b."id",b."date"::text AS date,COALESCE(b."occurredAt",b."date"::timestamptz) AS at,b."direction",b."amount"::text AS amount,b."classification",b."movementId",b."balanceAfter"::text AS "balanceAfter",
          b."reference",b."description",b."verification",b."classifiedByRuleId",(b."visibility"='HELD') AS held,e."kind" AS "entryKind",m."kind" AS "movementKind"
        FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
        WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL') AND b."date">=${since}::date
        ORDER BY COALESCE(b."occurredAt",b."date"::timestamptz),b."id" LIMIT 20000`),
      // the last reported balance BEFORE day D: if the statement shows one, it must equal the opening balance
      a.openingDate ? db.$queryRaw<any[]>(Prisma.sql`SELECT b."date"::text AS date,b."balanceAfter"::text AS "balanceAfter" FROM "AccountingBankTransaction" b
        WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND b."isSandbox"=FALSE AND b."visibility"='SHARED' AND b."balanceAfter" IS NOT NULL AND b."date"<${a.openingDate}::date
        ORDER BY b."date" DESC,COALESCE(b."occurredAt",b."date"::timestamptz) DESC,b."id" DESC LIMIT 1`) : Promise.resolve([]),
    ]);
    const sorted: Line[] = rows.map((r) => ({ id: r.id, date: r.date, at: new Date(r.at).toISOString(), direction: r.direction, amount: big(r.amount), classification: r.classification, movementId: r.movementId, balanceAfter: r.balanceAfter === null ? null : big(r.balanceAfter), reference: r.reference, description: r.description, held: !!r.held, entryKind: r.entryKind, movementKind: r.movementKind, verification: r.verification, classifiedByRuleId: r.classifiedByRuleId ?? null }));
    // Private (HELD) lines never feed a figure, an order or a balance: they only make the figure incomplete.
    const visible = chainOrder(sorted.filter((l) => !l.held), a.opening === null ? null : big(a.opening));
    const heldCount = sorted.length - visible.length;
    const lines = visible;
    const shareable = a.shareScope === null || a.shareScope === undefined || a.shareScope === "ALL";

    // Opening split: holderType stays PERSONAL; the owner declares how much of the opening balance was company money.
    const blockers: Blocker[] = [];
    let openCompany: bigint | null = null, openPersonal: bigint | null = null;
    if (a.opening === null || a.openingDate === null) blockers.push({ code: "NO_OPENING", message: "Chưa có số dư đầu ngày D và ngày D. Chủ nhập ở Thiết lập › Tài khoản, theo sao kê." });
    else if (a.companyOpening !== null && a.companyOpening !== undefined) { openCompany = big(a.companyOpening); openPersonal = big(a.opening) - openCompany; }
    else if (a.holderType === "COMPANY") { openCompany = big(a.opening); openPersonal = BigInt(0); }
    else blockers.push({ code: "OPENING_NOT_SPLIT", message: "Tài khoản cá nhân: chưa có số \"trong đó tiền công ty\" tại đầu ngày D nên chưa tách được tiền công ty và tiền riêng. Chủ nhập ở Thiết lập › Tài khoản." });

    const open = visible.filter((l) => effect(l) === null);
    const unIn = open.filter((l) => l.direction === "IN"), unOut = open.filter((l) => l.direction === "OUT");
    if (open.length) blockers.push({ code: "LINES_UNEXPLAINED", count: open.length, firstDate: open[0].date, message: `${open.length} dòng sao kê chưa phân loại (${unIn.length} tiền vào, ${unOut.length} tiền ra), sớm nhất ngày ${fmtDay(open[0].date)}.` });
    if (heldCount) blockers.push({ code: "PRIVATE_LINES", message: "Tài khoản có giao dịch đang giữ kín nên chưa tính đủ được." }); // no count: it would reveal private activity

    // Balance chain: every reported balance must follow the previous one (a break = a missing or extra line).
    let gaps = 0; const gapDays = new Set<string>();
    let prev: bigint | null = null;
    for (const l of shareable ? lines : []) {
      if (l.balanceAfter === null) continue;
      if (prev !== null && prev + (l.direction === "IN" ? l.amount : -l.amount) !== l.balanceAfter) { gaps++; gapDays.add(l.date); }
      prev = l.balanceAfter;
    }

    let netCompany = BigInt(0), netPersonal = BigInt(0);
    for (const l of visible) { const e = effect(l); if (e) { netCompany += e.company; netPersonal += e.personal; } }
    const ok = blockers.length === 0;
    const s4 = ok && openCompany !== null ? openCompany + netCompany : null;
    const s6 = ok && openPersonal !== null ? openPersonal + netPersonal : null;

    // S5 = a balance the BANK reported on the latest line (statement column or provider), never one we computed ourselves.
    const last = lines[lines.length - 1];
    const lastReported = shareable ? [...lines].reverse().find((l) => l.balanceAfter !== null) : undefined;
    const verified = !!(shareable && last && last.balanceAfter !== null);
    const s5 = verified ? last!.balanceAfter : null;
    const s5Source = verified ? (last!.verification === "VERIFIED" ? "PROVIDER" : "STATEMENT") : null;
    const s5Reason = !shareable ? "Tài khoản kết nối chỉ chia sẻ một phần nên không có số dư ngân hàng để đối chiếu."
      : !last ? "Chưa có sao kê nào từ ngày D."
      : !verified ? `Chưa xác minh số dư ngân hàng: dòng sao kê mới nhất (ngày ${fmtDay(last.date)}) không có cột số dư. Nhập sao kê có cột "Số dư".` : null;

    let s7: bigint | null = null; let s7Reason: string | null = null;
    if (s4 === null || s6 === null) s7Reason = "Chưa đủ dữ liệu: tiền công ty hoặc tiền riêng chưa tính được.";
    else if (s5 === null) s7Reason = s5Reason;
    else s7 = s5 - (s4 + s6);

    // ---- checks that a zero difference cannot prove (Đợt 1, bắt buộc C) ----
    const anomalies: Anomaly[] = [];
    // (1) personal money below zero: company money may have paid for something personal. A flag to verify, never a debt or a verdict.
    if (openPersonal !== null && !heldCount) {
      let run = openPersonal, low = BigInt(0), since: string | null = null;
      for (const l of visible) {
        const e = effect(l); if (!e) continue;
        run += e.personal;
        if (run < BigInt(0) && since === null) since = l.date;
        if (run < low) low = run;
      }
      if (low < BigInt(0)) anomalies.push({ code: "PERSONAL_NEGATIVE", amount: (-low).toString(), since: since ?? undefined, message: `Tiền riêng trên tài khoản bị âm tới ${(-low).toLocaleString("vi-VN")} đ từ ngày ${fmtDay(since!)}: có thể đã dùng tiền công ty cho khoản riêng, hoặc có dòng bị phân loại sai / thiếu dữ liệu. Cần xác minh.` });
    }
    // (2) the opening balance must agree with the statement around D (catches an end-of-day balance typed as start-of-day)
    if (a.opening !== null && a.openingDate) {
      const firstWithBalance = lines.find((l) => l.balanceAfter !== null);
      const firstIsFirst = firstWithBalance && lines[0] === firstWithBalance;
      if (firstIsFirst && big(a.opening) + (firstWithBalance!.direction === "IN" ? firstWithBalance!.amount : -firstWithBalance!.amount) !== firstWithBalance!.balanceAfter)
        anomalies.push({ code: "OPENING_MISMATCH", message: `Số dư đầu ngày D không khớp giao dịch đầu tiên ngày ${fmtDay(firstWithBalance!.date)}: có thể đã nhập số dư CUỐI ngày thay vì đầu ngày, hoặc sao kê thiếu giao dịch đầu ngày.` });
      const pre = beforeD[0];
      if (pre && big(pre.balanceAfter) !== big(a.opening))
        anomalies.push({ code: "OPENING_MISMATCH", message: `Số dư đầu ngày D khác số dư cuối ngày ${fmtDay(pre.date)} trên sao kê. Kiểm tra lại số dư đầu kỳ.` });
    }
    // (3) a missing or extra line in the statement
    if (gaps) anomalies.push({ code: "BALANCE_GAP", count: gaps, message: `${gaps} chỗ số dư không liền mạch: sao kê có thể thiếu hoặc thừa giao dịch.` });

    // Last fully explained day: the company money as of the end of the day before the first unexplained line.
    let certainThrough: string | null = null, certainAmount: bigint | null = null;
    const firstOpen = open[0]?.date;
    if (firstOpen && openCompany !== null && !heldCount && prevDay(firstOpen) >= a.openingDate) {
      certainThrough = prevDay(firstOpen);
      certainAmount = openCompany + visible.filter((l) => l.date < firstOpen).reduce((n, l) => n + (effect(l)?.company ?? BigInt(0)), BigInt(0));
    }

    // Day by day (newest first, last 62 days with activity). Protected lines leave the server masked for anyone but the accountant.
    const byDay = new Map<string, Line[]>();
    for (const l of visible) { const d = byDay.get(l.date) ?? []; d.push(l); byDay.set(l.date, d); }
    const history: any[] = [];
    let runCompany = openCompany, runPersonal = openPersonal, broken = openCompany === null || !!heldCount;
    for (const [d, ls] of [...byDay.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      for (const l of ls) { const e = effect(l); if (!e) broken = true; else if (!broken && runCompany !== null && runPersonal !== null) { runCompany += e.company; runPersonal += e.personal; } }
      const postable = ls.filter((l) => ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "ADVANCE_RETURN"].includes(l.classification) || (l.classification === "UNCLASSIFIED" && l.movementId));
      const dayLast = ls[ls.length - 1];
      const endBal = shareable && dayLast.balanceAfter !== null ? dayLast.balanceAfter : null; // only a balance the bank reported for the day's last line
      const company = broken ? null : runCompany, personal = broken ? null : runPersonal;
      history.push({
        date: d, lines: ls.length, classified: ls.filter((l) => effect(l) !== null).length,
        toMatch: postable.length, matched: postable.filter((l) => l.movementId).length,
        bankBalance: str(endBal), company: str(company), personal: str(personal),
        difference: endBal !== null && company !== null && personal !== null ? str(endBal - company - personal) : null,
        balanceGap: gapDays.has(d),
        items: ls.slice(0, 50).map((l) => {
          const shown = maskBankRow({ holderType: a.holderType, classification: l.classification, description: l.description, reference: l.reference }, opts.role);
          return { id: l.id, direction: l.direction, amount: l.amount.toString(), classification: l.classification, label: LINE_LABELS[l.classification] ?? l.classification, description: shown.description, reference: shown.reference || null, masked: shown.masked, matched: !!l.movementId };
        }),
      });
    }
    history.reverse();

    // Đối chiếu tuần: only when every line of the account is visible and the bank shares its balances.
    const weeksReason = !shareable ? "Tài khoản kết nối chỉ chia sẻ một phần nên không đối chiếu được theo tuần."
      : heldCount ? "Tài khoản có giao dịch đang giữ kín nên chưa đối chiếu được theo tuần." : null;
    const orphans = s10Rows.filter((m) => m.accountId === a.id).map((m) => ({ id: m.id, entryId: m.entryId, direction: m.direction, amount: m.amount, date: m.date, title: m.title ?? null, party: m.party ?? null }));
    const weeks = weeksReason ? [] : weeklyChecks(lines, { today, opening: a.opening === null ? null : big(a.opening), openingDate: a.openingDate ?? null, orphans, gapDays, role: opts.role, holderType: a.holderType });

    return {
      account: { id: a.id, name: a.name, last4: a.last4, holderType: a.holderType, openingDate: a.openingDate, openingBalance: a.opening, companyOpeningBalance: a.companyOpening ?? null, lastImportAt: a.lastImportAt, latestLineDate: last ? last.date : null },
      lines: visible, blockers, anomalies,
      s4: str(s4), s5: str(s5), s5Reason, s5At: verified ? last!.date : null, s5Time: verified && last!.verification === "VERIFIED" ? last!.at : null, s5Source, lastReported: lastReported ? { amount: str(lastReported.balanceAfter), date: lastReported.date } : null,
      s6: str(s6), s7: str(s7), s7Reason,
      certainThrough, certainAmount: str(certainAmount),
      balanceGaps: gaps, history: history.slice(0, 62),
      weeks, weeksReason,
    };
  }));

  // ---- period figures (S1, S2, S3, S8) over every company account ----
  const inPeriod = perAccount.flatMap((p) => p.lines).filter((l) => l.date >= from && l.date <= to);
  const sum = (ls: Line[]) => ls.reduce((n, l) => n + l.amount, BigInt(0));
  const funding = inPeriod.filter((l) => l.direction === "IN" && l.classification === "FUNDING");
  const outLines = inPeriod.filter(isCompanyOut);
  const inLines = inPeriod.filter(isCompanyBack);
  const unOutP = inPeriod.filter((l) => l.direction === "OUT" && effect(l) === null);
  const unInP = inPeriod.filter((l) => l.direction === "IN" && effect(l) === null);
  const groups = new Map<string, { key: string; label: string; out: bigint; back: bigint; lines: number }>();
  const g = (k: string) => { if (!groups.has(k)) groups.set(k, { key: k, label: GROUP_LABELS[k] ?? k, out: BigInt(0), back: BigInt(0), lines: 0 }); return groups.get(k)!; };
  for (const l of outLines) { const x = g(outGroup(l)); x.out += l.amount; x.lines++; }
  for (const l of inPeriod.filter(isRefund)) { g("ADVANCE").back += l.amount; }
  const order = ["PURCHASE", "EXPENSE", "DEBT", "ADVANCE", "PAYROLL", "RETURN_TO_FUNDER"];
  const groupList = [...groups.values()].sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key)).map((x) => ({ key: x.key, label: x.label, out: x.out.toString(), back: x.back.toString(), lines: x.lines }));

  const advPeople = advRows.map((r) => ({ id: r.id, who: r.who, since: r.date, outstanding: big(r.paid) - big(r.returned) - big(r.expensed) })).filter((r) => r.outstanding > BigInt(0)).sort((x, y) => (x.since < y.since ? -1 : 1));
  const s9 = advPeople.reduce((n, r) => n + r.outstanding, BigInt(0)) + big(advUnbooked[0].amount);
  const isFinalExpense = (l: Line) => ["EXPENSE", "PURCHASE"].includes(l.classification) || (l.classification === "UNCLASSIFIED" && ["EXPENSE", "PAYROLL"].includes(l.entryKind ?? ""));
  const finalExpense = sum(outLines.filter((l) => isFinalExpense(l) && l.entryKind !== "PAYABLE")) + big(settledRows[0].amount);
  const s10In = s10Rows.filter((m) => m.direction === "IN").reduce((n, m) => n + big(m.amount), BigInt(0));
  const s10Out = s10Rows.filter((m) => m.direction === "OUT").reduce((n, m) => n + big(m.amount), BigInt(0));

  // ---- personal lines: the owner sees totals, a count and warnings, never the text (Đợt 1, quyết định 1) ----
  const personalIn = inPeriod.filter((l) => l.classification === PERSONAL && l.direction === "IN");
  const personalOut = inPeriod.filter((l) => l.classification === PERSONAL && l.direction === "OUT");
  const anomalies: Anomaly[] = perAccount.flatMap((p) => p.anomalies);
  // A personal payment with the same amount as a company bank payment recorded nearby but never seen on a statement: maybe mislabelled.
  const dayDiff = (x: string, y: string) => Math.abs(Date.parse(`${x}T00:00:00Z`) - Date.parse(`${y}T00:00:00Z`)) / 86400000;
  const suspects = perAccount.flatMap((p) => p.lines).filter((l) => l.classification === PERSONAL && s10Rows.some((m) => m.direction === l.direction && big(m.amount) === l.amount && dayDiff(m.date, l.date) <= SUSPECT_DAYS));
  if (suspects.length) anomalies.push({ code: "PERSONAL_LOOKS_COMPANY", count: suspects.length, amount: sum(suspects).toString(), message: `${suspects.length} khoản riêng có cùng số tiền với khoản công ty đã ghi nhưng chưa thấy trên sao kê. Kiểm tra có bị phân loại nhầm không.` });

  const allKnown = perAccount.length > 0 && perAccount.every((p) => p.s4 !== null);
  const total = (k: "s4" | "s5" | "s6" | "s7") => (perAccount.length && perAccount.every((p) => p[k] !== null) ? perAccount.reduce((n, p) => n + big(p[k]), BigInt(0)).toString() : null);
  const s4 = allKnown ? total("s4") : null;
  const s7 = total("s7");
  const noCompany = { code: "NO_COMPANY_ACCOUNT", message: "Chưa có tài khoản nào được chủ khai báo là tài khoản kế toán (dùng thu/chi hộ công ty)." };
  const periodBlock = (ls: Line[], dir: string): Blocker[] => (ls.length ? [{ code: "LINES_UNEXPLAINED", count: ls.length, firstDate: ls[0].date, message: `${ls.length} dòng tiền ${dir} trong kỳ chưa phân loại.` }] : []);

  // ---- two different reconciliations (Đợt 1, bắt buộc D) ----
  const s4Blockers = company.length ? perAccount.flatMap((p) => p.blockers) : [noCompany];
  const balanceState = !company.length || s4 === null ? "INSUFFICIENT"
    : perAccount.some((p) => p.s5 === null) ? "UNVERIFIED"
    : s7 !== null && BigInt(s7) === BigInt(0) ? "MATCH" : "MISMATCH";
  const allLines = perAccount.flatMap((p) => p.lines);
  const unclassified = allLines.filter((l) => effect(l) === null).length;
  const toMatch = allLines.filter((l) => !l.movementId && ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "ADVANCE_RETURN"].includes(l.classification)).length;
  const transactionsOpen = unclassified + toMatch + s10Rows.length;
  const status = balanceState === "INSUFFICIENT" ? "INSUFFICIENT"
    : balanceState === "MISMATCH" ? "MISMATCH"
    : anomalies.length ? "ANOMALY"
    : balanceState === "UNVERIFIED" ? "UNVERIFIED"
    : transactionsOpen ? "OPEN" : "RECONCILED";
  const latest = perAccount.map((p) => p.account.latestLineDate).filter(Boolean).sort().pop() ?? null;
  // Đợt 1 acceptance: where the bank balance comes from. A = the statement file the accountant uploaded; B = a bank connection verified by the provider; C = none.
  const sources = company.length ? perAccount.map((p) => p.s5Source) : [null];
  const verification = sources.some((x) => x === null) ? "NONE" : sources.every((x) => x === "PROVIDER") ? "BANK_CONNECTION" : "STATEMENT_FILE";
  const one = perAccount.length === 1 ? perAccount[0] : null;
  const lastImport = perAccount.map((p) => p.account.lastImportAt).filter(Boolean).map((x: any) => new Date(x).toISOString()).sort().pop() ?? null;

  return serialize({
    generatedAt: new Date().toISOString(),
    range: { from, to },
    hasCompanyAccount: company.length > 0,
    dataThrough: { latestLineDate: latest, lastImportAt: lastImport },
    status,
    balanceCheck: { verification, gaps: perAccount.reduce((n, p) => n + p.balanceGaps, 0), asOf: one?.s5At ?? null, asOfTime: one?.s5Time ?? null, state: balanceState, difference: s7, reason: perAccount.find((p) => p.s7Reason)?.s7Reason ?? (company.length ? null : noCompany.message), verifiedAt: perAccount.length === 1 ? perAccount[0].s5At : null, source: perAccount.length === 1 ? perAccount[0].s5Source : null, lastReported: perAccount.length === 1 ? perAccount[0].lastReported : null },
    transactionCheck: { unclassified, toMatch, recordedNotOnStatement: s10Rows.length, open: transactionsOpen },
    anomalies,
    personal: { lines: personalIn.length + personalOut.length, in: sum(personalIn).toString(), out: sum(personalOut).toString(), note: "Chỉ hiện tổng và số lượng giao dịch riêng của chủ tài khoản; nội dung từng khoản không hiển thị cho người khác." },
    funders,
    s1: { amount: sum(funding).toString(), lines: funding.length, pending: { count: fundingPending[0].n, amount: fundingPending[0].amount } },
    s2: company.length && !unOutP.length ? { amount: sum(outLines).toString(), lines: outLines.length, groups: groupList } : { amount: null, groups: groupList, blockers: company.length ? periodBlock(unOutP, "ra") : [noCompany] },
    s3: company.length && !unInP.length ? { amount: sum(inLines).toString(), lines: inLines.length } : { amount: null, blockers: company.length ? periodBlock(unInP, "vào") : [noCompany] },
    s4: { amount: s4, asOf: latest, blockers: s4Blockers, certainThrough: perAccount.length === 1 ? perAccount[0].certainThrough : null, certainAmount: perAccount.length === 1 ? perAccount[0].certainAmount : null },
    s5: { amount: total("s5"), at: perAccount.length === 1 ? perAccount[0].s5At : null, atTime: one?.s5Time ?? null, verification, source: perAccount.length === 1 ? perAccount[0].s5Source : null, reason: perAccount.find((p) => p.s5Reason)?.s5Reason ?? (company.length ? null : noCompany.message) },
    s6: { amount: total("s6"), asOf: latest },
    s7: { amount: s7, asOf: one?.s5At ?? null, verification, reason: perAccount.find((p) => p.s7Reason)?.s7Reason ?? (company.length ? null : noCompany.message), balanceGaps: perAccount.reduce((n, p) => n + p.balanceGaps, 0) },
    s8: { amount: finalExpense.toString(), settledAdvances: settledRows[0].amount, note: "Chi phí cuối cùng: chi phí và mua hàng trong kỳ cộng phần tạm ứng đã quyết toán bằng chứng từ. Trả nợ cũ và tạm ứng chưa quyết toán không tính." },
    s9: { amount: s9.toString(), notBooked: advUnbooked[0].amount, people: advPeople.slice(0, 20).map((r) => ({ ...r, outstanding: r.outstanding.toString() })) },
    s10: { count: s10Rows.length, in: s10In.toString(), out: s10Out.toString(), withoutAccount: orphanMov[0].n, items: s10Rows.slice(0, 20) },
    s11: { amount: s4 === null ? null : (big(s4) - s10Out + s10In).toString() },
    accounts: perAccount.map(({ lines: _l, ...p }) => p),
  });
}
