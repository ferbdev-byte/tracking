import { Prisma } from "@prisma/client";
import { date, serialize } from "../accounting/rules";
import { isProtectedLine, seesPrivateDetail, MASKED_TEXT } from "../accounting/privacy";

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
  RETURN_TO_FUNDER: "Hoàn trả người cấp",
  REVENUE: "Doanh thu",
  ADVANCE_RETURN: "Hoàn ứng",
  FUNDING: "Tiền cấp",
};
const LINE_LABELS: Record<string, string> = {
  UNCLASSIFIED: "Chưa phân loại", FUNDING: "Tiền cấp", REVENUE: "Doanh thu", EXPENSE: "Chi phí vận hành", PURCHASE: "Mua hàng",
  ADVANCE: "Tạm ứng", INTERNAL_TRANSFER: "Chuyển nội bộ", ADVANCE_RETURN: "Hoàn ứng", RETURN_TO_FUNDER: "Hoàn trả người cấp", PERSONAL: "Khoản riêng",
};

type Blocker = { code: string; message: string; count?: number; firstDate?: string };
type Line = { id: string; date: string; at: string; direction: "IN" | "OUT"; amount: bigint; classification: string; movementId: string | null; balanceAfter: bigint | null; reference: string; description: string; held: boolean; entryKind: string | null };

const big = (s: unknown) => BigInt(String(s ?? "0"));
const str = (n: bigint | null) => (n === null ? null : n.toString());
const fmtDay = (d: string) => d.split("-").reverse().join("/");
const prevDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

/** Signed effect of one line on company money and on personal money. null = the line is not explained yet. */
function effect(l: Line): { company: bigint; personal: bigint } | null {
  const s = l.direction === "IN" ? l.amount : -l.amount;
  if (l.held || l.classification === "UNCLASSIFIED") return null;
  if (l.classification === PERSONAL) return { company: BigInt(0), personal: s };
  if (l.classification === TRANSFER) return { company: s, personal: BigInt(0) };
  if (l.direction === "IN" && COMPANY_IN.includes(l.classification)) return { company: s, personal: BigInt(0) };
  if (l.direction === "OUT" && COMPANY_OUT.includes(l.classification)) return { company: s, personal: BigInt(0) };
  return null; // a label that does not fit the direction: treat as not explained
}

/** Which money-out group a line belongs to: a matched record's kind is more precise than the bank label. */
function outGroup(l: Line): string {
  if (l.entryKind === "PAYROLL") return "PAYROLL";
  if (l.entryKind === "PAYABLE") return "DEBT";
  return l.classification;
}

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

export async function moneyMetrics(db: DB, org: string, opts: { from?: string | null; to?: string | null; role?: string | null } = {}) {
  const accounts = await db.$queryRaw<any[]>`SELECT a."id",a."name",a."accountLast4" AS "last4",a."holderType",a."bookTreatment",a."openingBalance"::text AS opening,a."openingDate"::text AS "openingDate",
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

  // ---- per company account: S4, S5, S6, S7 and the day-by-day reconciliation history ----
  const perAccount = await Promise.all(company.map(async (a: any) => {
    const since = a.openingDate ?? from;
    const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT b."id",b."date"::text AS date,COALESCE(b."occurredAt",b."date"::timestamptz) AS at,b."direction",b."amount"::text AS amount,b."classification",b."movementId",b."balanceAfter"::text AS "balanceAfter",
        b."reference",b."description",(b."visibility"='HELD') AS held,e."kind" AS "entryKind"
      FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
      WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL') AND b."date">=${since}::date
      ORDER BY COALESCE(b."occurredAt",b."date"::timestamptz),b."id" LIMIT 20000`);
    const sorted: Line[] = rows.map((r) => ({ id: r.id, date: r.date, at: new Date(r.at).toISOString(), direction: r.direction, amount: big(r.amount), classification: r.classification, movementId: r.movementId, balanceAfter: r.balanceAfter === null ? null : big(r.balanceAfter), reference: r.reference, description: r.description, held: !!r.held, entryKind: r.entryKind }));
    // Private (HELD) lines never feed a figure, an order or a balance: they only make the figure incomplete.
    const visible = chainOrder(sorted.filter((l) => !l.held), a.opening === null ? null : big(a.opening));
    const heldCount = sorted.length - visible.length;
    const lines = visible;
    const shareable = a.shareScope === null || a.shareScope === undefined || a.shareScope === "ALL";

    // Opening split. Until gate 3 adds "company money at D", only an account the company itself owns has a known split (all company, no personal money).
    const blockers: Blocker[] = [];
    let openCompany: bigint | null = null, openPersonal: bigint | null = null;
    if (a.opening === null || a.openingDate === null) blockers.push({ code: "NO_OPENING", message: "Chưa có số dư đầu kỳ và ngày bắt đầu theo dõi (ngày chuyển đổi D). Chủ nhập ở Thiết lập › Tài khoản." });
    else if (a.holderType === "COMPANY") { openCompany = big(a.opening); openPersonal = BigInt(0); }
    else blockers.push({ code: "OPENING_NOT_SPLIT", message: "Tài khoản đứng tên cá nhân nên có thể có tiền riêng. Chưa có số \"trong đó tiền công ty tại ngày D\" (sẽ có ở bước thêm dữ liệu đã duyệt riêng), nên chưa tách được tiền công ty và tiền riêng." });

    const open = visible.filter((l) => effect(l) === null);
    const unIn = open.filter((l) => l.direction === "IN"), unOut = open.filter((l) => l.direction === "OUT");
    if (open.length) blockers.push({ code: "LINES_UNEXPLAINED", count: open.length, firstDate: open[0].date, message: `${open.length} dòng sao kê chưa phân loại (${unIn.length} tiền vào, ${unOut.length} tiền ra), sớm nhất ngày ${fmtDay(open[0].date)}.` });
    if (heldCount) blockers.push({ code: "PRIVATE_LINES", message: "Tài khoản có giao dịch đang giữ kín nên chưa tính đủ được." }); // no count: it would reveal private activity

    // Balance chain: every reported balance must follow the previous one.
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

    // S5: the bank's own balance on the most recent line, only where the account's activity is fully shared.
    const last = shareable ? lines[lines.length - 1] : undefined;
    const lastWithBalance = shareable ? [...lines].reverse().find((l) => l.balanceAfter !== null) : undefined;
    const s5 = lastWithBalance ? lastWithBalance.balanceAfter : null;
    const s5Reason = !shareable ? "Tài khoản kết nối chỉ chia sẻ một phần nên không hiện số dư ngân hàng." : !lastWithBalance ? "Chưa có dòng sao kê nào kèm số dư." : null;

    let s7: bigint | null = null; let s7Reason: string | null = null;
    if (s4 === null || s6 === null) s7Reason = "Chưa so được: tiền công ty hoặc tiền riêng chưa tính được.";
    else if (s5 === null) s7Reason = s5Reason;
    else if (last && last.balanceAfter === null) s7Reason = "Dòng sao kê mới nhất không có số dư nên chưa so cùng thời điểm được.";
    else s7 = s5 - (s4 + s6);

    // Last fully explained day: the company money as of the end of the day before the first unexplained line.
    let certainThrough: string | null = null, certainAmount: bigint | null = null;
    const firstOpen = open[0]?.date;
    if (firstOpen && openCompany !== null && !heldCount && prevDay(firstOpen) >= a.openingDate) {
      certainThrough = prevDay(firstOpen);
      certainAmount = openCompany + visible.filter((l) => l.date < firstOpen).reduce((n, l) => n + (effect(l)?.company ?? BigInt(0)), BigInt(0));
    }

    // Day by day (newest first, last 62 days with activity).
    const byDay = new Map<string, Line[]>();
    for (const l of visible) { const d = byDay.get(l.date) ?? []; d.push(l); byDay.set(l.date, d); }
    const history: any[] = [];
    let runCompany = openCompany, runPersonal = openPersonal, broken = openCompany === null || !!heldCount;
    for (const [d, ls] of [...byDay.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      for (const l of ls) { const e = effect(l); if (!e) broken = true; else if (!broken && runCompany !== null && runPersonal !== null) { runCompany += e.company; runPersonal += e.personal; } }
      const postable = ls.filter((l) => ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "ADVANCE_RETURN"].includes(l.classification));
      const endBal = shareable ? [...ls].reverse().find((l) => l.balanceAfter !== null)?.balanceAfter ?? null : null;
      const company = broken ? null : runCompany, personal = broken ? null : runPersonal;
      history.push({
        date: d, lines: ls.length, classified: ls.filter((l) => effect(l) !== null).length,
        toMatch: postable.length, matched: postable.filter((l) => l.movementId).length,
        bankBalance: str(endBal), company: str(company), personal: str(personal),
        difference: endBal !== null && company !== null && personal !== null && ls[ls.length - 1].balanceAfter !== null ? str(endBal - company - personal) : null,
        balanceGap: gapDays.has(d),
        items: ls.slice(0, 50).map((l) => ({
          id: l.id, direction: l.direction, amount: l.amount.toString(), classification: l.classification, label: LINE_LABELS[l.classification] ?? l.classification,
          // personal lines keep their privacy: amount and label only
          // privacy-compat: a held line (personal account, unclassified or personal) shows no text to anyone but the accountant
          ...(isProtectedLine({ holderType: a.holderType, classification: l.classification }) && !seesPrivateDetail(opts.role)
            ? { description: MASKED_TEXT[l.classification] ?? MASKED_TEXT.UNCLASSIFIED, reference: null, masked: true }
            : { description: l.classification === PERSONAL ? null : l.description, reference: l.classification === PERSONAL ? null : l.reference, masked: false }),
          matched: !!l.movementId,
        })),
      });
    }
    history.reverse();

    return {
      account: { id: a.id, name: a.name, last4: a.last4, holderType: a.holderType, openingDate: a.openingDate, openingBalance: a.opening, lastImportAt: a.lastImportAt, latestLineDate: lines.length ? lines[lines.length - 1].date : null },
      lines: visible, blockers,
      s4: str(s4), s5: str(s5), s5Reason, s5At: lastWithBalance?.date ?? null, s6: str(s6), s7: str(s7), s7Reason,
      certainThrough, certainAmount: str(certainAmount),
      balanceGaps: gaps, history: history.slice(0, 62),
    };
  }));

  // ---- period figures (S1, S2, S3, S8) over every company account ----
  const inPeriod = perAccount.flatMap((p) => p.lines).filter((l) => l.date >= from && l.date <= to);
  const sum = (ls: Line[]) => ls.reduce((n, l) => n + l.amount, BigInt(0));
  const funding = inPeriod.filter((l) => l.direction === "IN" && l.classification === "FUNDING");
  const outLines = inPeriod.filter((l) => l.direction === "OUT" && COMPANY_OUT.includes(l.classification));
  const inLines = inPeriod.filter((l) => l.direction === "IN" && ["REVENUE", "ADVANCE_RETURN"].includes(l.classification));
  const unOutP = inPeriod.filter((l) => l.direction === "OUT" && effect(l) === null);
  const unInP = inPeriod.filter((l) => l.direction === "IN" && effect(l) === null);
  const groups = new Map<string, { key: string; label: string; out: bigint; back: bigint; lines: number }>();
  const g = (k: string) => { if (!groups.has(k)) groups.set(k, { key: k, label: GROUP_LABELS[k] ?? k, out: BigInt(0), back: BigInt(0), lines: 0 }); return groups.get(k)!; };
  for (const l of outLines) { const x = g(outGroup(l)); x.out += l.amount; x.lines++; }
  for (const l of inPeriod.filter((l) => l.direction === "IN" && l.classification === "ADVANCE_RETURN")) { g("ADVANCE").back += l.amount; }
  const order = ["PURCHASE", "EXPENSE", "DEBT", "ADVANCE", "PAYROLL", "RETURN_TO_FUNDER"];
  const groupList = [...groups.values()].sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key)).map((x) => ({ key: x.key, label: x.label, out: x.out.toString(), back: x.back.toString(), lines: x.lines }));

  const advPeople = advRows.map((r) => ({ id: r.id, who: r.who, since: r.date, outstanding: big(r.paid) - big(r.returned) - big(r.expensed) })).filter((r) => r.outstanding > BigInt(0)).sort((x, y) => (x.since < y.since ? -1 : 1));
  const s9 = advPeople.reduce((n, r) => n + r.outstanding, BigInt(0)) + big(advUnbooked[0].amount);
  const finalExpense = sum(outLines.filter((l) => ["EXPENSE", "PURCHASE"].includes(l.classification) && !["PAYABLE"].includes(l.entryKind ?? ""))) + big(settledRows[0].amount);
  const s10In = s10Rows.filter((m) => m.direction === "IN").reduce((n, m) => n + big(m.amount), BigInt(0));
  const s10Out = s10Rows.filter((m) => m.direction === "OUT").reduce((n, m) => n + big(m.amount), BigInt(0));

  const allKnown = perAccount.length > 0 && perAccount.every((p) => p.s4 !== null);
  const total = (k: "s4" | "s5" | "s6" | "s7") => (perAccount.length && perAccount.every((p) => p[k] !== null) ? perAccount.reduce((n, p) => n + big(p[k]), BigInt(0)).toString() : null);
  const s4 = allKnown ? total("s4") : null;
  const noCompany = { code: "NO_COMPANY_ACCOUNT", message: "Chưa có tài khoản nào được chủ khai báo là tài khoản kế toán (tính vào sổ công ty)." };
  const periodBlock = (ls: Line[], dir: string): Blocker[] => (ls.length ? [{ code: "LINES_UNEXPLAINED", count: ls.length, firstDate: ls[0].date, message: `${ls.length} dòng tiền ${dir} trong kỳ chưa phân loại.` }] : []);

  return serialize({
    generatedAt: new Date().toISOString(),
    range: { from, to },
    hasCompanyAccount: company.length > 0,
    funders,
    s1: { amount: sum(funding).toString(), lines: funding.length, pending: { count: fundingPending[0].n, amount: fundingPending[0].amount } },
    s2: company.length && !unOutP.length ? { amount: sum(outLines).toString(), lines: outLines.length, groups: groupList } : { amount: null, groups: groupList, blockers: company.length ? periodBlock(unOutP, "ra") : [noCompany] },
    s3: company.length && !unInP.length ? { amount: sum(inLines).toString(), lines: inLines.length } : { amount: null, blockers: company.length ? periodBlock(unInP, "vào") : [noCompany] },
    s4: { amount: s4, blockers: company.length ? perAccount.flatMap((p) => p.blockers) : [noCompany], certainThrough: perAccount.length === 1 ? perAccount[0].certainThrough : null, certainAmount: perAccount.length === 1 ? perAccount[0].certainAmount : null },
    s5: { amount: total("s5"), at: perAccount.length === 1 ? perAccount[0].s5At : null, reason: perAccount.find((p) => p.s5Reason)?.s5Reason ?? (company.length ? null : noCompany.message) },
    s6: { amount: total("s6") },
    s7: { amount: total("s7"), reason: perAccount.find((p) => p.s7Reason)?.s7Reason ?? (company.length ? null : noCompany.message), balanceGaps: perAccount.reduce((n, p) => n + p.balanceGaps, 0) },
    s8: { amount: finalExpense.toString(), settledAdvances: settledRows[0].amount, note: "Chi phí cuối cùng: chi phí và mua hàng trong kỳ cộng phần tạm ứng đã quyết toán bằng chứng từ. Trả nợ cũ và tạm ứng chưa quyết toán không tính." },
    s9: { amount: s9.toString(), notBooked: advUnbooked[0].amount, people: advPeople.slice(0, 20).map((r) => ({ ...r, outstanding: r.outstanding.toString() })) },
    s10: { count: s10Rows.length, in: s10In.toString(), out: s10Out.toString(), withoutAccount: orphanMov[0].n, items: s10Rows.slice(0, 20) },
    s11: { amount: s4 === null ? null : (big(s4) - s10Out + s10In).toString() },
    accounts: perAccount.map(({ lines: _l, ...p }) => p),
  });
}
