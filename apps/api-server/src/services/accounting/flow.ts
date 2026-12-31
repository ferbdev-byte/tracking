import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, date, isAccountingOwner, uuid, TRANSFER_KINDS } from "./rules";
import type { Actor } from "./workflow";
import { isKeptBy, keeperError } from "./keeper";
import { REAL_LINE } from "./bankFeed";
import { fold } from "./bankRules";
import { cashOnHand } from "./cash";
import { bigSpends, spendLimit } from "./spendLimit";
import { chainOrder, weekOf, type Line as ChainLine } from "../bank/metrics";

/**
 * Dòng tiền (B242; owner 25/12/2026: accounting on the admin "giờ chỉ đảm nhận việc biến động dòng tiền"). Read: money in and out
 * per day through the company's bank accounts and the cash box (the books) — today, this week, this month, the last 30 days — the
 * balance now (bank balances: SUPER_ADMIN only), the lines of one day with their hand-picked label, and the owner's warnings.
 * Write: the label of one money-out line, picked by a person. Nothing here records money, guesses a label or files a line to anyone.
 *
 * Counted: every real line of a company-book bank account and every cash movement, except the holder's own money (PERSONAL,
 * never listed) and money moving between the company's own accounts (listed, not counted). An accountant sees the bank lines of
 * the accounts they keep, in full, exactly as in Biến động ACB, and the cash book like GET /cash.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const FLOW_TAGS = ["SALARY", "OPERATIONS", "PAYMENT", "OTHER"] as const;
export type FlowTag = (typeof FLOW_TAGS)[number];
export const DAYS = 30;
const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const vnTime = (at: unknown) => (at ? new Date(new Date(String(at instanceof Date ? at.toISOString() : at)).getTime() + 7 * 3600000).toISOString().slice(11, 16) : null);
const day = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);

export type FlowLine = { id: string; date: string; direction: "IN" | "OUT"; amount: string; counted: boolean; tag: FlowTag | null };
type Pair = { in: bigint; out: bigint };
const zero = (): Pair => ({ in: BigInt(0), out: BigInt(0) });
const text = (p: Pair) => ({ in: p.in.toString(), out: p.out.toString() });

/** Totals of the counted lines: today, this week (Monday first), this month, each of the last 30 days, and money out by label this month. Pure. */
export function summarize(lines: FlowLine[], today: string) {
  const weekFrom = weekOf(today).from;
  const monthFrom = `${today.slice(0, 8)}01`;
  const first = addDays(today, 1 - DAYS);
  const periods = { today: zero(), week: zero(), month: zero() };
  const byDay = new Map<string, Pair>();
  for (let i = 0; i < DAYS; i++) byDay.set(addDays(first, i), zero());
  const byTag: Record<FlowTag | "UNTAGGED", bigint> = { SALARY: BigInt(0), OPERATIONS: BigInt(0), PAYMENT: BigInt(0), OTHER: BigInt(0), UNTAGGED: BigInt(0) };
  let untagged = 0;
  const untaggedDays = new Set<string>(); // F2a (B258): where those lines are, so "Phân loại" opens a day that has one
  for (const l of lines) {
    if (!l.counted || l.date > today) continue;
    const amount = BigInt(l.amount);
    const put = (p: Pair) => { if (l.direction === "IN") p.in += amount; else p.out += amount; };
    if (l.date === today) put(periods.today);
    if (l.date >= weekFrom) put(periods.week);
    if (l.date >= monthFrom) put(periods.month);
    const d = byDay.get(l.date);
    if (d) put(d);
    if (l.direction === "OUT") {
      if (l.date >= monthFrom) byTag[l.tag ?? "UNTAGGED"] += amount;
      if (l.date >= first && !l.tag) { untagged++; untaggedDays.add(l.date); }
    }
  }
  return {
    periods: {
      today: { from: today, to: today, ...text(periods.today) },
      week: { from: weekFrom, to: today, ...text(periods.week) },
      month: { from: monthFrom, to: today, ...text(periods.month) },
    },
    days: [...byDay].map(([date, p]) => ({ date, ...text(p) })),
    tags: { month: Object.fromEntries(Object.entries(byTag).map(([k, v]) => [k, v.toString()])) as Record<FlowTag | "UNTAGGED", string>, untagged, untaggedDays: [...untaggedDays].sort().reverse() },
  };
}

/**
 * "Người nhận lần đầu": the bank sends no account number for the other side, only the transfer text. The key is that text without
 * accents, without any word holding a digit (references, dates, amounts) and without the account's own words; null when too little
 * is left to compare. A warning only (the screen says the machine compared the text and may be wrong): never a person, never a record.
 */
export function recipientKey(description: unknown, own: unknown[] = []) {
  const ownWords = new Set(fold(own.filter(Boolean).join(" ")).split(" ").filter(Boolean));
  const key = fold(description).split(" ").filter((w) => w && !/\d/.test(w) && !ownWords.has(w)).join(" ");
  return key.length >= 4 ? key : null;
}
/** Ids (of `window`) whose key no earlier money-out line has. `history`: every money-out line, oldest first. Pure. */
export function firstTimeOut(history: { id: string; key: string | null }[], window: Set<string>) {
  const seen = new Set<string>();
  const fresh: string[] = [];
  for (const h of history) {
    if (!h.key || seen.has(h.key)) continue;
    seen.add(h.key);
    if (window.has(h.id)) fresh.push(h.id);
  }
  return fresh;
}

const bankLines = (db: DB, org: string, ids: string[], from: string, to: string) => db.$queryRaw<any[]>`
  SELECT b."id",b."accountId",b."date"::text AS "date",b."occurredAt",b."direction",b."amount"::text AS "amount",b."classification",b."description",
    t."detail"->>'tag' AS "tag",t."createdAt" AS "taggedAt",tu."fullName" AS "taggedBy"
  FROM "AccountingBankTransaction" b
  LEFT JOIN LATERAL (SELECT h."detail",h."createdAt",h."actorId" FROM "AccountingBankHistory" h
    WHERE h."transactionId"=b."id" AND h."organizationId"=b."organizationId" AND h."action"='FLOW_TAG' ORDER BY h."createdAt" DESC,h."id" DESC LIMIT 1) t ON TRUE
  LEFT JOIN "User" tu ON tu."id"=t."actorId"
  WHERE b."organizationId"=${org} AND b."accountId"=ANY(${ids}::text[]) AND ${REAL_LINE} AND b."classification"<>'PERSONAL'
    AND b."date" BETWEEN ${from}::date AND ${to}::date`;
// a correction and the movement it cancels: no money moved (the cash book's own rule)
const MOVED = Prisma.sql`m."kind"<>'REVERSAL' AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")`;
const cashLines = (db: DB, org: string, from: string, to: string) => db.$queryRaw<any[]>`
  SELECT m."id",m."date"::text AS "date",m."direction",m."amount"::text AS "amount",e."kind",e."title",e."party",
    t."detail"->>'tag' AS "tag",t."createdAt" AS "taggedAt",tu."fullName" AS "taggedBy"
  FROM "AccountingMovement" m
  JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
  LEFT JOIN LATERAL (SELECT h."detail",h."createdAt",h."actorId" FROM "AccountingHistory" h
    WHERE h."entryId"=m."entryId" AND h."organizationId"=m."organizationId" AND h."action"='FLOW_TAG' AND h."detail"->>'movementId'=m."id"
    ORDER BY h."createdAt" DESC,h."id" DESC LIMIT 1) t ON TRUE
  LEFT JOIN "User" tu ON tu."id"=t."actorId"
  WHERE m."organizationId"=${org} AND m."method"='CASH' AND ${MOVED} AND m."date" BETWEEN ${from}::date AND ${to}::date`;

/** The bank's balance after the newest line that reports one, per account (that day's lines in balance-chain order: statements carry no time). */
async function bankBalances(db: DB, org: string, accounts: any[]) {
  const ids = accounts.map((a) => a.id);
  const rows = await db.$queryRaw<any[]>`WITH shown AS (SELECT b.* FROM "AccountingBankTransaction" b WHERE b."organizationId"=${org} AND b."accountId"=ANY(${ids}::text[]) AND ${REAL_LINE})
    SELECT s."id",s."accountId",s."date"::text AS "date",s."occurredAt",s."direction",s."amount"::text AS "amount",s."balanceAfter"::text AS "balanceAfter"
    FROM shown s WHERE s."date"=(SELECT MAX(x."date") FROM shown x WHERE x."accountId"=s."accountId" AND x."balanceAfter" IS NOT NULL)
    ORDER BY s."accountId",s."occurredAt" NULLS FIRST,s."createdAt",s."id"`;
  return accounts.map((a) => {
    const lines = rows.filter((r) => r.accountId === a.id).map((r) => ({ ...r, amount: BigInt(r.amount), balanceAfter: r.balanceAfter === null ? null : BigInt(r.balanceAfter) }));
    const last = chainOrder(lines as unknown as ChainLine[], null).filter((l) => l.balanceAfter !== null).pop() as any;
    return { accountId: a.id, name: label(a), amount: last ? String(last.balanceAfter) : null, date: last?.date ?? null, time: vnTime(last?.occurredAt), personalHolder: a.holderType === "PERSONAL" };
  });
}
// a name that already carries the last four digits (e.g. "TK công ty ...1234") keeps them once
const label = (a: { name: string; accountLast4?: string | null }) => (a.accountLast4 && !a.name.includes(a.accountLast4) ? `${a.name} …${a.accountLast4}` : a.name);

/** B257: "week" or "month" lists every line of this week (from Monday) or of this month at once; nothing = the lines of one day. */
function rangeOf(v: unknown): "week" | "month" | null {
  if (v === undefined || v === "") return null;
  if (v === "week" || v === "month") return v;
  throw new AccountingError("Chọn tuần này hoặc tháng này.", 400, { code: "FLOW_RANGE" });
}

export async function flow(db: DB, actor: Actor, opts: { day?: unknown; range?: unknown; today?: string } = {}) {
  const org = actor.organizationId;
  const owner = isAccountingOwner(actor.role);
  const today = opts.today ?? vnToday();
  const range = rangeOf(opts.range);
  const asked = range || opts.day === undefined || opts.day === "" ? today : date(opts.day);
  if (asked > today) throw new AccountingError("Chọn một ngày từ hôm nay trở về trước.", 400, { code: "FLOW_DAY_FUTURE" });
  const first = addDays(today, 1 - DAYS);
  const monthFrom = `${today.slice(0, 8)}01`;
  const from = monthFrom < first ? monthFrom : first;

  // B255: every read is started at once (those needing the accounts or the limit right after them), so the page waits for the
  // longest chain of round trips to the database, not for the twelve reads one after another. Same reads, same results.
  const accountsRead = db.$queryRaw<any[]>`SELECT a."id",a."name",a."bankName",a."accountLast4",a."statementKey",a."holderNote",a."holderType",a."keeperUserId",a."type",a."bookTreatment",a."isActive"
    FROM "AccountingAccount" a WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."bookTreatment"='COMPANY' AND a."isActive"=TRUE
      AND (${owner} OR a."keeperUserId"=${actor.id}) ORDER BY a."name"`;
  const read = async (ids: string[], a: string, b: string) => {
    const [bank, cash] = await Promise.all([ids.length ? bankLines(db, org, ids, a, b) : [], cashLines(db, org, a, b)]);
    return [...bank.map((l) => ({ ...l, source: "BANK" as const })), ...cash.map((l) => ({ ...l, source: "CASH" as const }))];
  };
  const limitRead = owner ? spendLimit(db, org) : null;
  const [accounts, windowRows, cash, bankBalance, limit, big, history] = await Promise.all([
    accountsRead,
    accountsRead.then((a) => read(a.map((x) => x.id), from, today)),
    cashOnHand(db, org),
    accountsRead.then((a) => (owner && a.length ? bankBalances(db, org, a) : [])),
    limitRead,
    limitRead && limitRead.then((l) => bigSpends(db, org, l, 50)),
    owner ? accountsRead.then((a) => (a.length ? db.$queryRaw<any[]>`SELECT b."id",b."accountId",b."description" FROM "AccountingBankTransaction" b
      WHERE b."organizationId"=${org} AND b."accountId"=ANY(${a.map((x) => x.id)}::text[]) AND ${REAL_LINE} AND b."direction"='OUT'
        AND b."classification" NOT IN ('PERSONAL','INTERNAL_TRANSFER') AND b."date"<=${today}::date
      ORDER BY b."date",b."occurredAt" NULLS FIRST,b."createdAt",b."id"` : [])) : [],
  ]);
  const ids = accounts.map((a) => a.id);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const rangeFrom = range === "week" ? weekOf(today).from : monthFrom;
  const dayRows = range ? windowRows.filter((l) => l.date >= rangeFrom)
    : asked >= from ? windowRows.filter((l) => l.date === asked) : await read(ids, asked, asked);

  const shape = (l: any) => {
    const internal = l.source === "BANK" ? l.classification === "INTERNAL_TRANSFER" : TRANSFER_KINDS.includes(l.kind);
    const counted = !internal;
    return {
      id: l.id as string, source: l.source as "BANK" | "CASH", date: l.date as string, direction: l.direction as "IN" | "OUT", amount: l.amount as string, counted,
      account: l.source === "BANK" ? label(byId.get(l.accountId)) : "Tiền mặt",
      time: l.source === "BANK" ? vnTime(l.occurredAt) : null,
      text: l.source === "BANK" ? (l.description as string) : [l.title, l.party].filter(Boolean).join(" · "),
      note: internal ? "INTERNAL" : l.source === "BANK" && l.classification === "FUNDING" ? "FUNDING" : null,
      tag: ((FLOW_TAGS as readonly string[]).includes(l.tag) ? l.tag : null) as FlowTag | null,
      taggedBy: (l.taggedBy as string | null) ?? null,
      taggedAt: l.taggedAt ? new Date(l.taggedAt).toISOString() : null,
      // the keeper or the SUPER_ADMIN for a bank line (an accountant only ever sees the accounts they keep), anyone in accounting for cash
      canTag: counted && l.direction === "OUT",
      alerts: [] as ("BIG" | "NEW")[],
    };
  };
  const all = windowRows.map(shape);
  const sum = summarize(all, today);
  const lines = dayRows.map(shape);

  const balance = {
    bankVisible: owner,
    bank: bankBalance,
    cash: cash.movements > 0 || cash.opening ? { amount: cash.balance as string, since: (cash.since as string | null) ?? null, problem: cash.openingProblem } : null,
  };

  let alerts: null | { limit: string; big: { total: number; items: any[] }; fresh: { total: number; items: any[] } } = null;
  if (owner && limit !== null && big) {
    const recent = all.filter((l) => l.source === "BANK" && l.counted && l.direction === "OUT" && l.date >= first);
    const freshIds = new Set(firstTimeOut(history.map((h) => {
      const a = byId.get(h.accountId);
      return { id: h.id, key: recipientKey(h.description, [a?.name, a?.bankName, a?.accountLast4, a?.statementKey, a?.holderNote]) };
    }), new Set(recent.map((l) => l.id))));
    const bigIds = new Set(big.items.map((b: any) => b.id));
    for (const l of lines) {
      if (bigIds.has(l.id)) l.alerts.push("BIG");
      if (freshIds.has(l.id)) l.alerts.push("NEW");
    }
    const fresh = recent.filter((l) => freshIds.has(l.id)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    alerts = {
      limit: limit.toString(),
      big: { total: big.total, items: big.items.map((b: any) => ({ id: b.id, date: day(b.date), amount: String(b.amount), text: b.description, account: b.account })) },
      fresh: { total: fresh.length, items: fresh.slice(0, 20).map((l) => ({ id: l.id, date: l.date, time: l.time, amount: l.amount, text: l.text, account: l.account })) },
    };
  }

  lines.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1)
    || (a.time === b.time ? 0 : a.time === null ? 1 : b.time === null ? -1 : a.time < b.time ? 1 : -1) || a.source.localeCompare(b.source) || a.id.localeCompare(b.id));
  return { generatedAt: new Date().toISOString(), today, day: asked, range, accounts: accounts.length, ...sum, lines, balance, alerts };
}

const notFound = () => new AccountingError("Không tìm thấy khoản này trong dòng tiền.", 404);
function outOnly(direction: string, internal: boolean) {
  if (direction !== "OUT") throw new AccountingError("Chỉ gắn nhãn cho khoản tiền ra.", 409, { code: "TAG_OUT_ONLY" });
  if (internal) throw new AccountingError("Tiền chuyển giữa các tài khoản của công ty không tính vào dòng tiền, nên không gắn nhãn.", 409, { code: "TAG_INTERNAL" });
}
const audit = (tx: DB, actor: Actor, type: string, id: string, tag: FlowTag | null, before: string | null) =>
  tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FLOW_TAG',${type},${id},${JSON.stringify({ role: actor.role, result: "SUCCESS", tag, before })})`;

/**
 * The label of one money-out line, picked by a person (or cleared with tag null). The line is locked first, so two people at once
 * are taken one after the other; the same label again writes nothing; the history row's id is made once by the client, so a second
 * press or a retry after a dropped connection writes no second row. Each change keeps who, when and the label before (line history
 * and the audit log); no amount and no transfer text go into the audit log.
 */
export async function setTag(tx: DB, actor: Actor, input: any) {
  const rowId = uuid(input?.id);
  const lineId = uuid(input?.lineId);
  const raw = input?.tag ?? null;
  if (raw !== null && !(FLOW_TAGS as readonly string[]).includes(raw))
    throw new AccountingError("Chọn một nhãn: lương, vận hành, chi trả hoặc khác.", 400, { code: "TAG_INVALID" });
  const tag = raw as FlowTag | null;
  const org = actor.organizationId;
  if (input?.source === "BANK") {
    const line = (await tx.$queryRaw<any[]>`SELECT b."id",b."direction",b."classification",a."type",a."bookTreatment",a."isActive",a."keeperUserId"
      FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
      WHERE b."id"=${lineId} AND b."organizationId"=${org} AND ${REAL_LINE} FOR UPDATE OF b`)[0];
    if (!line || line.classification === "PERSONAL" || line.bookTreatment !== "COMPANY") throw notFound();
    if (!isAccountingOwner(actor.role) && !isKeptBy(line, actor.id)) throw keeperError();
    outOnly(line.direction, line.classification === "INTERNAL_TRANSFER");
    const before: string | null = (await tx.$queryRaw<any[]>`SELECT "detail"->>'tag' AS "tag" FROM "AccountingBankHistory"
      WHERE "transactionId"=${lineId} AND "organizationId"=${org} AND "action"='FLOW_TAG' ORDER BY "createdAt" DESC,"id" DESC LIMIT 1`)[0]?.tag ?? null;
    if (before === tag) return { lineId, tag, replay: true };
    const wrote = await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail","createdAt")
      VALUES (${rowId},${org},${lineId},${actor.id},'FLOW_TAG',${JSON.stringify({ tag, before })}::jsonb,clock_timestamp()) ON CONFLICT ("id") DO NOTHING`;
    if (!wrote) return { lineId, tag: before, replay: true };
    await audit(tx, actor, "AccountingBankTransaction", lineId, tag, before);
    return { lineId, tag, replay: false };
  }
  if (input?.source === "CASH") {
    const m = (await tx.$queryRaw<any[]>`SELECT m."id",m."entryId",m."direction",e."kind" FROM "AccountingMovement" m
      JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
      WHERE m."id"=${lineId} AND m."organizationId"=${org} AND m."method"='CASH' AND ${MOVED} FOR UPDATE OF m`)[0];
    if (!m) throw notFound();
    outOnly(m.direction, TRANSFER_KINDS.includes(m.kind));
    const before: string | null = (await tx.$queryRaw<any[]>`SELECT "detail"->>'tag' AS "tag" FROM "AccountingHistory"
      WHERE "entryId"=${m.entryId} AND "organizationId"=${org} AND "action"='FLOW_TAG' AND "detail"->>'movementId'=${lineId} ORDER BY "createdAt" DESC,"id" DESC LIMIT 1`)[0]?.tag ?? null;
    if (before === tag) return { lineId, tag, replay: true };
    const wrote = await tx.$executeRaw`INSERT INTO "AccountingHistory" ("id","entryId","organizationId","actorId","action","detail","createdAt")
      VALUES (${rowId},${m.entryId},${org},${actor.id},'FLOW_TAG',${JSON.stringify({ movementId: lineId, tag, before })}::jsonb,clock_timestamp()) ON CONFLICT ("id") DO NOTHING`;
    if (!wrote) return { lineId, tag: before, replay: true };
    await audit(tx, actor, "AccountingMovement", lineId, tag, before);
    return { lineId, tag, replay: false };
  }
  throw new AccountingError("Không rõ khoản ở ngân hàng hay tiền mặt.", 400, { code: "TAG_SOURCE" });
}
