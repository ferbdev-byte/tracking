import { Prisma } from "@prisma/client";
import { AccountingError, isAccountingOwner, text, uuid } from "./rules";
import type { Actor } from "./workflow";
import { isKeptBy, keeperError } from "./keeper";
import { classify, CLASSIFICATIONS } from "./bankStatements";
import * as bankRules from "./bankRules";
import { createEntryFromLine, POSTABLE } from "./bankPosting";
import { depositFromLine } from "./cash";
import { scrapOn } from "./features";

/**
 * Biến động tài khoản kế toán (07/11/2026). The accountant's ACB movements arrive by themselves (SePay polling); the account's
 * rules label the ones they recognise. This is the one list the keeper works from, and the one press that settles a line:
 *  - WAITING: nobody knows yet what it is → the keeper picks the purpose (and party); the machine suggests a party it finds by name.
 *  - MACHINE: a rule labelled it → confirmed with the rule's group and party ("Xác nhận tất cả" on the page sends one press each).
 *  - DONE: it has its record, or it is not income/expense (funding, internal transfer, refund) and is labelled.
 * Nothing is recorded without a person's press. Papers are optional (the record says "thiếu chứng từ" and the daily reminder exists).
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/** Lines that are real, proven and visible to the company (the same as what may be posted). */
export const REAL_LINE = Prisma.sql`b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')`;
/** Days of settled lines shown; unsettled lines are always shown, however old. */
const DONE_DAYS = 31;
const LIMIT = 300;

export type FeedState = "WAITING" | "MACHINE" | "DONE";
export function stateOf(l: { movementId?: string | null; classification: string; classifiedByRuleId?: string | null }): FeedState {
  if (l.movementId) return "DONE";
  if (l.classification === "UNCLASSIFIED") return "WAITING";
  if (POSTABLE[l.classification]) return l.classifiedByRuleId ? "MACHINE" : "WAITING";
  return "DONE";
}

/** The party whose (accent-free) name appears as whole words in the content; the longest name wins. */
export function suggestParty(description: unknown, parties: { id: string; name: string }[]) {
  const content = ` ${bankRules.fold(description)} `;
  let best: { id: string; name: string } | null = null;
  for (const p of parties) {
    const name = bankRules.fold(p.name);
    if (name.length >= 3 && content.includes(` ${name} `) && (!best || name.length > bankRules.fold(best.name).length)) best = p;
  }
  return best;
}

/** Words offered for "lần sau tự nhận như vậy": the party's name when it is in the content, else up to three words that stand
 *  next to each other in the content, carry no number and are not the account's own name/bank/holder. A rule matches whole words
 *  in order (bankRules), so words picked across a gap ("thanh toan tien dien" minus "toan" = "thanh tien dien") never match and
 *  the confirm was refused. A run of two words or more is preferred to a lone word. Same rule as the web's suggestPattern. */
export function suggestPattern(description: unknown, own: string[], partyName?: string | null) {
  const ownWords = new Set(bankRules.fold(own.filter(Boolean).join(" ")).split(" ").filter(Boolean));
  const content = bankRules.fold(description);
  if (partyName) {
    const name = bankRules.fold(partyName);
    if (name.length >= 4 && ` ${content} `.includes(` ${name} `) && !name.split(" ").every((w) => ownWords.has(w))) return name;
  }
  const runs: string[][] = [[]];
  for (const w of content.split(" ")) {
    if (w && !/\d/.test(w) && !ownWords.has(w)) runs[runs.length - 1].push(w);
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  const best = runs.find((r) => r.length >= 2) ?? runs.find((r) => r.join(" ").length >= 4) ?? [];
  const words = best.slice(0, 3).join(" ");
  return words.length >= 4 ? words : null;
}

export async function feed(db: DB, actor: Actor, opts: { accountId?: string | null } = {}) {
  const owner = isAccountingOwner(actor.role);
  const org = actor.organizationId;
  const accountId = opts.accountId ? uuid(opts.accountId) : null;
  const accounts = await db.$queryRaw<any[]>`SELECT a."id",a."name",a."bankName",a."accountLast4",a."statementKey",a."holderNote",a."keeperUserId",k."fullName" AS "keeperName",
      c."status" AS "connectionStatus",c."lastSyncAt",c."lastSyncStatus",c."lastError" IS NOT NULL AS "connectionError"
    FROM "AccountingAccount" a
    LEFT JOIN "User" k ON k."id"=a."keeperUserId"
    LEFT JOIN LATERAL (SELECT x."status",x."lastSyncAt",x."lastSyncStatus",x."lastError" FROM "BankConnection" x
      WHERE x."accountId"=a."id" AND x."organizationId"=a."organizationId" AND x."environment"='LIVE' ORDER BY (x."status"='ACTIVE') DESC,x."createdAt" DESC LIMIT 1) c ON TRUE
    WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."bookTreatment"='COMPANY' AND a."isActive"=TRUE
      AND (${owner} OR a."keeperUserId"=${actor.id}) AND (${accountId}::text IS NULL OR a."id"=${accountId})
    ORDER BY a."name"`;
  if (accountId && !accounts.length) throw keeperError();
  const ids = accounts.map((a) => a.id);
  const empty = { accounts: [], lines: [], counts: { waiting: 0, machine: 0, done: 0, missingPaper: 0 } };
  if (!ids.length) return empty;
  const lines = await db.$queryRaw<any[]>`SELECT b."id",b."accountId",b."date"::text AS "date",b."occurredAt",b."direction",b."amount"::text AS "amount",b."description",b."reference",
      b."classification",b."classifiedByRuleId",b."movementId",r."pattern" AS "rulePattern",r."category" AS "ruleCategory",r."partyId" AS "rulePartyId",rp."name" AS "rulePartyName",
      m."entryId",e."title" AS "entryTitle",e."category" AS "entryCategory",e."party" AS "entryParty",e."kind" AS "entryKind",
      (e."id" IS NOT NULL AND e."kind"='EXPENSE' AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId")) AS "missingPaper"
    FROM "AccountingBankTransaction" b
    LEFT JOIN "AccountingBankRule" r ON r."id"=b."classifiedByRuleId" AND r."organizationId"=b."organizationId"
    LEFT JOIN "AccountingParty" rp ON rp."id"=r."partyId" AND rp."organizationId"=b."organizationId"
    LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId"
    LEFT JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=b."organizationId"
    WHERE b."organizationId"=${org} AND b."accountId"=ANY(${ids}::text[]) AND ${REAL_LINE}
      AND (${owner} OR b."classification"<>'PERSONAL')
      AND ((b."movementId" IS NULL AND b."classification" IN ('UNCLASSIFIED','REVENUE','EXPENSE','PURCHASE','ADVANCE'))
        OR b."date">=((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-${DONE_DAYS}::int))
    ORDER BY b."date" DESC,b."occurredAt" DESC NULLS LAST,b."id" DESC LIMIT ${LIMIT}`;
  const parties = await db.$queryRaw<any[]>`SELECT "id","name" FROM "AccountingParty" WHERE "organizationId"=${org} AND "isActive"=TRUE ORDER BY "name" LIMIT 1000`;
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const out = lines.map((l) => {
    // B242: with the scrap trade off a rule's label (words in the transfer text) is not offered: its line waits for a press
    const byRule = !scrapOn() && stateOf(l) === "MACHINE";
    const state: FeedState = byRule ? "WAITING" : stateOf(l);
    const a = byId.get(l.accountId);
    // B242: with the scrap trade off, nobody is guessed from the name in the transfer and no rule is offered (chosen by hand)
    const party = state === "DONE" || !scrapOn() ? null : l.rulePartyId ? { id: l.rulePartyId, name: l.rulePartyName } : suggestParty(l.description, parties);
    return {
      ...l, state,
      suggestion: state === "DONE" ? null : {
        classification: l.classification === "UNCLASSIFIED" || byRule ? null : l.classification,
        category: byRule ? null : l.ruleCategory ?? (POSTABLE[l.classification]?.defaultCategory ?? null),
        party,
        pattern: scrapOn() ? suggestPattern(l.description, [a?.name, a?.bankName, a?.accountLast4, a?.statementKey, a?.holderNote], party?.name) : null,
      },
    };
  });
  const counts = {
    waiting: out.filter((l) => l.state === "WAITING").length,
    machine: out.filter((l) => l.state === "MACHINE").length,
    done: out.filter((l) => l.state === "DONE").length,
    missingPaper: out.filter((l) => l.missingPaper).length,
  };
  return { accounts, lines: out, counts };
}

/**
 * One press settles one line, in ONE transaction: label it (when the label changes or a rule gave it), save "lần sau tự nhận
 * như vậy" (optional), and record it (income, expense, purchase, advance) from the line itself. The record id is made once by the
 * client, so a second press, a retry after a dropped connection or a second device never makes a second record: the line is
 * locked first, and the existing protections of createEntryFromLine (one line one movement, one line one record) still apply.
 */
export async function confirm(tx: DB, actor: Actor, lineId: string, input: any) {
  const id = uuid(lineId);
  const rows = await tx.$queryRaw<any[]>`SELECT b."id",b."accountId",b."direction",b."classification",b."classifiedByRuleId",b."movementId",
      a."type",a."bookTreatment",a."isActive",a."keeperUserId"
    FROM "AccountingBankTransaction" b LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    WHERE b."id"=${id} AND b."organizationId"=${actor.organizationId} AND ${REAL_LINE} FOR UPDATE OF b`;
  const line = rows[0];
  if (!line) throw new AccountingError("Không tìm thấy giao dịch, hoặc giao dịch chưa được xác minh hay là dữ liệu thử nghiệm.", 404);
  if (!isAccountingOwner(actor.role) && !isKeptBy(line, actor.id)) throw keeperError();
  if (line.classification === "PERSONAL")
    throw new AccountingError("Khoản riêng do SUPER_ADMIN xử lý ở màn Ngân hàng.", 409, { code: "PERSONAL_OWNER_ONLY" });

  const label = String(input?.classification || (line.classification !== "UNCLASSIFIED" ? line.classification : ""));
  if (label === "PERSONAL") throw new AccountingError("Chỉ SUPER_ADMIN ghi khoản riêng, ở màn Ngân hàng.", 403, { code: "PERSONAL_OWNER_ONLY" });
  if (!label || label === "UNCLASSIFIED" || !CLASSIFICATIONS.includes(label)) throw new AccountingError("Chọn khoản này là gì.", 400, { code: "LABEL_REQUIRED" });
  const plan = POSTABLE[label];

  // "Nộp tiền mặt" / "Rút tiền mặt" (09/11/2026): a line that is cash moving between the bank and the cash box becomes an internal
  // transfer matched to that deposit or withdrawal (recorded from the line when it was not recorded yet).
  if (input?.cashDeposit === true || input?.cashWithdrawal === true) {
    const want = input?.cashDeposit === true ? "IN" : "OUT";
    if (label !== "INTERNAL_TRANSFER" || line.direction !== want)
      throw new AccountingError(want === "IN" ? "“Nộp tiền mặt” chỉ dùng cho tiền vào, loại chuyển nội bộ." : "“Rút tiền mặt” chỉ dùng cho tiền ra, loại chuyển nội bộ.", 400, { code: "CASH_DEPOSIT_LABEL" });
    if (!line.movementId && (line.classification !== label || line.classifiedByRuleId)) await classify(tx, actor, { ids: [id], classification: label });
    const done = await depositFromLine(tx, actor, id, { id: input?.id, note: input?.note, confirmDuplicate: input?.confirmDuplicate, duplicateReason: input?.duplicateReason });
    return { lineId: id, classification: label, entryId: null, depositId: done.id, ruleId: null, replay: done.replay };
  }

  // "Chuyển giữa tài khoản" with the other company bank account chosen (B164): the line is recorded as one transfer between the
  // two accounts, or matched to the half the other account's line already recorded. A second press answers with what exists.
  if (label === "INTERNAL_TRANSFER" && input?.transferAccountId) {
    if (!line.movementId && (line.classification !== label || line.classifiedByRuleId)) await classify(tx, actor, { ids: [id], classification: label });
    const done = await createEntryFromLine(tx, actor, id, { id: input?.id, transferAccountId: input.transferAccountId, note: input?.note, confirmDuplicate: input?.confirmDuplicate, duplicateReason: input?.duplicateReason });
    return { lineId: id, classification: label, entryId: null, transferId: done.transferId, ruleId: null, replay: done.replay };
  }

  // Already settled (a second press, a retry, another device): answer with what exists, never write again.
  if (line.movementId) {
    if (!plan) return { lineId: id, classification: line.classification, entryId: null, ruleId: null, replay: true };
    const again = await createEntryFromLine(tx, actor, id, { id: input?.id });
    return { lineId: id, classification: line.classification, entryId: again.entryId, ruleId: null, replay: again.replay };
  }
  if (!plan && line.classification === label && !line.classifiedByRuleId)
    return { lineId: id, classification: label, entryId: null, ruleId: null, replay: true };

  const rule = line.classifiedByRuleId
    ? (await tx.$queryRaw<any[]>`SELECT "category","partyId" FROM "AccountingBankRule" WHERE "id"=${line.classifiedByRuleId} AND "organizationId"=${actor.organizationId}`)[0] ?? null
    : null;
  // B242: with the scrap trade off, an old rule's person and purpose group are not put on the record (picked by hand)
  const sameAsRule = scrapOn() && !!rule && line.classification === label;
  const category = text(input?.category || "", 100, false) || (sameAsRule ? rule.category : null) || undefined;
  const partyId = input?.partyId ? uuid(input.partyId) : input?.noParty === true ? null : sameAsRule ? rule.partyId ?? null : null;
  if (plan?.kind === "ADVANCE" && !partyId) throw new AccountingError("Chọn người nhận tiền ứng.", 400, { code: "PARTY_REQUIRED" });

  if (line.classification !== label || line.classifiedByRuleId) await classify(tx, actor, { ids: [id], classification: label });

  let ruleId: string | null = null;
  if (input?.remember) {
    const saved = await bankRules.create(tx, actor, {
      id: input.remember.id, accountId: line.accountId, direction: line.direction, pattern: input.remember.pattern, classification: label,
      category: plan ? category ?? plan.defaultCategory ?? null : null, partyId: plan ? partyId : null, fromLineId: id,
    });
    ruleId = saved.rule?.id ?? null;
  }
  if (!plan) return { lineId: id, classification: label, entryId: null, ruleId, replay: false };
  const party = partyId ? { partyId } : plan.kind === "ADVANCE" ? {} : { noParty: true };
  const posted = await createEntryFromLine(tx, actor, id, { id: input?.id, category, title: input?.title, ...party, notCashTransfer: input?.notCashTransfer, notCashTransferReason: input?.notCashTransferReason });
  return { lineId: id, classification: label, entryId: posted.entryId, ruleId, replay: posted.replay };
}
