import { Prisma } from "@prisma/client";
import { serialize } from "../accounting/rules";
import { maskBankRow } from "../accounting/privacy";
import { chainOrder, effect, isCompanyOut, outGroup, GROUP_LABELS, type Line } from "./metrics";

/**
 * Đợt nạp (B116 GĐ1): the money the funder puts on the accountant's ACB account, one round at a time. A round starts with a
 * money-in line labelled FUNDING (several in a row before anything else moves are one round) and runs until the next one.
 *   còn từ đợt trước + nạp + tiền vào khác − đã chi − tiền ra khác = còn lại, compared with the balance ACB reports.
 * Read-only. Lines are the real, proven, shared ones (same rule as metrics.ts); HELD lines never feed a figure.
 * A balance is shown only for an account whose connection shares everything (or that has none), like flowSummary.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw">;
const ITEMS = 20;
const signed = (l: Line) => (l.direction === "IN" ? l.amount : -l.amount);
const str = (n: bigint | null) => (n === null ? null : n.toString());

export type Round = {
  from: string; to: string; funded: string; fundLines: number; carried: string | null; otherIn: string; spent: string; otherOut: string;
  remaining: string | null; bank: string | null; bankAt: string | null; difference: string | null; state: "MATCH" | "MISMATCH" | "UNKNOWN"; reason: string | null;
  groups: { key: string; label: string; amount: string; lines: number }[];
  unexplained: { count: number; amount: string; items: { id: string; date: string; amount: string; description: string }[] };
};

/** Pure: cut one account's lines (balance-chain order) into rounds, newest first. Lines before the first transfer belong to no round. */
export function splitRounds(lines: Line[], opts: { shareable: boolean; holderType?: string | null; role?: string | null }): Round[] {
  const isFund = (l: Line) => l.direction === "IN" && l.classification === "FUNDING";
  const starts: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!isFund(lines[i])) continue;
    // a second transfer right after the first (nothing else in between) tops up the same round
    if (starts.length && lines.slice(starts[starts.length - 1], i).every(isFund)) continue;
    starts.push(i);
  }

  // bank balance before each line: the last balance ACB reported, carried forward by the lines without one
  const before: (bigint | null)[] = [];
  let known: bigint | null = null;
  for (const l of lines) {
    before.push(known !== null ? known : l.balanceAfter !== null ? l.balanceAfter - signed(l) : null);
    known = l.balanceAfter !== null ? l.balanceAfter : known === null ? null : known + signed(l);
  }

  const sum = (xs: Line[]) => xs.reduce((n, l) => n + l.amount, BigInt(0));
  return starts.map((start, k): Round => {
    const ls = lines.slice(start, k + 1 < starts.length ? starts[k + 1] : lines.length);
    const fund = ls.filter(isFund);
    const out = ls.filter(isCompanyOut);
    const otherOut = ls.filter((l) => l.direction === "OUT" && !isCompanyOut(l));
    const otherIn = ls.filter((l) => l.direction === "IN" && !isFund(l));
    const carried = opts.shareable ? before[start] : null;
    const remaining = carried === null ? null : carried + sum(fund) + sum(otherIn) - sum(out) - sum(otherOut);
    const last = ls[ls.length - 1];
    const bank = opts.shareable && last.balanceAfter !== null ? last.balanceAfter : null;
    const difference = remaining !== null && bank !== null ? bank - remaining : null;
    const groups = new Map<string, { key: string; label: string; amount: bigint; lines: number }>();
    for (const l of out) {
      const key = outGroup(l);
      const g = groups.get(key) ?? { key, label: GROUP_LABELS[key] ?? key, amount: BigInt(0), lines: 0 };
      g.amount += l.amount; g.lines++; groups.set(key, g);
    }
    const open = ls.filter((l) => l.direction === "OUT" && effect(l) === null);
    return {
      from: ls[0].date, to: last.date, funded: sum(fund).toString(), fundLines: fund.length, carried: str(carried),
      otherIn: sum(otherIn).toString(), spent: sum(out).toString(), otherOut: sum(otherOut).toString(),
      remaining: str(remaining), bank: str(bank), bankAt: bank === null ? null : last.date, difference: str(difference),
      state: difference === null ? "UNKNOWN" : difference === BigInt(0) ? "MATCH" : "MISMATCH",
      reason: !opts.shareable ? "Tài khoản chỉ chia sẻ một phần nên không có số dư ACB để so."
        : carried === null ? "Chưa biết số dư trước đợt: sao kê chưa có cột số dư."
        : bank === null ? "Dòng sao kê mới nhất của đợt không có số dư ACB." : null,
      groups: [...groups.values()].sort((x, y) => (x.amount > y.amount ? -1 : 1)).map((g) => ({ ...g, amount: g.amount.toString() })),
      unexplained: {
        count: open.length, amount: sum(open).toString(),
        items: open.slice(0, ITEMS).map((l) => ({ id: l.id, date: l.date, amount: l.amount.toString(), description: maskBankRow({ holderType: opts.holderType, classification: l.classification, description: l.description, reference: l.reference }, opts.role).description })),
      },
    };
  }).reverse();
}

/** Every company account's rounds. The owner gets the last 12; anyone else only the round now running (what is left to spend). */
export async function fundingRounds(db: DB, org: string, opts: { owner: boolean; role?: string | null }) {
  const accounts = await db.$queryRaw<any[]>`SELECT a."id",a."name",a."accountLast4" AS "last4",a."holderType",
      (SELECT c."shareScope" FROM "BankConnection" c WHERE c."accountId"=a."id" AND c."organizationId"=a."organizationId" AND c."status"<>'REVOKED' LIMIT 1) AS "shareScope"
    FROM "AccountingAccount" a WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."isActive"=TRUE AND a."bookTreatment"='COMPANY' ORDER BY a."name"`;
  const data = await Promise.all(accounts.map(async (a: any) => {
    const rows = await db.$queryRaw<any[]>`SELECT b."id",b."date"::text AS date,COALESCE(b."occurredAt",b."date"::timestamptz) AS at,b."direction",b."amount"::text AS amount,b."classification",b."movementId",
        b."balanceAfter"::text AS "balanceAfter",b."reference",b."description",e."kind" AS "entryKind",m."kind" AS "movementKind"
      FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
      WHERE b."organizationId"=${org} AND b."accountId"=${a.id} AND b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')
      ORDER BY COALESCE(b."occurredAt",b."date"::timestamptz),b."id" LIMIT 20000`;
    const lines: Line[] = rows.map((r) => ({ id: r.id, date: r.date, at: new Date(r.at).toISOString(), direction: r.direction, amount: BigInt(r.amount), classification: r.classification, movementId: r.movementId, balanceAfter: r.balanceAfter === null ? null : BigInt(r.balanceAfter), reference: r.reference, description: r.description, held: false, entryKind: r.entryKind, movementKind: r.movementKind }));
    const shareable = a.shareScope === null || a.shareScope === undefined || a.shareScope === "ALL";
    const rounds = splitRounds(chainOrder(lines, null), { shareable, holderType: a.holderType, role: opts.role });
    return { account: { id: a.id, name: a.name, last4: a.last4 }, current: rounds[0] ?? null, previous: opts.owner ? rounds.slice(1, 12) : [] };
  }));
  return serialize({ accounts: data });
}
