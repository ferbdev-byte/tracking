/**
 * Làm lại Kế toán, đợt 5 — quy tắc cho dòng sao kê lặp lại. The accountant says once "lines like this are always X": on one
 * company account, one direction, the description contains these words. From then on a NEW statement line that fits is
 * classified on import, exactly as if the person had picked the label (same columns, bank history CLASSIFY), plus the id of
 * the rule, so the screen can say which rule did it and the person can undo it with one press (/bank/classify back to
 * UNCLASSIFIED clears the rule id in the same statement).
 *
 * A rule only classifies. It never creates a record, never writes money and never matches a line to a record: matching
 * stays with "Ghép chắc chắn" or a manual match, both confirmed by a person. It never touches a line that is matched,
 * already labelled, private (HELD), a test line or one that is not proven. It never says PERSONAL (that label needs the
 * person's confirmation line by line, and a reason when a company payment of the same amount is near); the database
 * refuses it as well. When two rules fit one line with different labels, the line is left for a person.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, text, uuid } from "./rules";
import type { Actor } from "./workflow";
import { seesPrivateDetail } from "./privacy";
import { isKeptBy, keeperError } from "./keeper";
import { requireScrap, scrapOn } from "./features";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Rule = { id: string; accountId: string; direction: string; pattern: string; classification: string; createdAt: Date | string };

/** Labels a rule may give: never UNCLASSIFIED (no label) and never PERSONAL. */
export const RULE_LABELS = ["FUNDING", "REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "ADVANCE_RETURN"];
const FITS: Record<string, string[]> = {
  IN: ["FUNDING", "REVENUE", "ADVANCE_RETURN", "INTERNAL_TRANSFER"],
  OUT: ["EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER"],
};
/** Lines a new rule classifies at once (the oldest waiting ones first); anything beyond waits for the person as before. */
const MAX_APPLY = 500;
const WAITING = Prisma.sql`"classification"='UNCLASSIFIED' AND "movementId" IS NULL AND "visibility"='SHARED' AND "isSandbox"=FALSE AND "scope"='REAL' AND "verification" IN ('VERIFIED','MANUAL') AND "accountId" IS NOT NULL`;

/** Accent-free lower-case words: how a rule's words and a line's description are both compared. */
export const fold = (s: unknown) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Whole words in order: "phi sms" fits "PHI SMS BANKING T10/2026", and "an" never fits inside "thanh". */
export const ruleFits = (pattern: string, description: unknown) => ` ${fold(description)} `.includes(` ${pattern} `);

/** The rule that labels this line, or null when none fits or the rules that fit disagree (a person decides then). */
export function decide(rules: Rule[], line: { accountId: string | null; direction: string; description: unknown }): Rule | null {
  const hits = rules.filter((r) => r.accountId === line.accountId && r.direction === line.direction && ruleFits(r.pattern, line.description));
  if (!hits.length || new Set(hits.map((r) => r.classification)).size > 1) return null;
  // the most specific words first, then the oldest rule
  return hits.sort((a, b) => b.pattern.length - a.pattern.length || +new Date(a.createdAt) - +new Date(b.createdAt))[0];
}

const activeRules = (db: DB, org: string, accountId: string) =>
  db.$queryRaw<Rule[]>`SELECT "id","accountId","direction","pattern","classification","createdAt" FROM "AccountingBankRule" WHERE "organizationId"=${org} AND "accountId"=${accountId} AND "disabledAt" IS NULL`;

/**
 * Label the given lines by the rules. Only a line that is still waiting is touched, under its row lock and with the same
 * condition again in the UPDATE, so a second request or a person labelling it meanwhile wins and nothing is written twice.
 * `only`: a new rule classifies only the lines IT fits (an older rule never re-labels a line a person had set back).
 */
async function apply(tx: DB, actor: Actor, ids: string[], rules: Rule[], only: Rule | null) {
  if (!ids.length || !rules.length) return 0;
  const lines = await tx.$queryRaw<any[]>`SELECT "id","accountId","direction","description" FROM "AccountingBankTransaction"
    WHERE "organizationId"=${actor.organizationId} AND "id" = ANY(${ids}::text[]) AND ${WAITING} ORDER BY "id" FOR UPDATE`;
  let classified = 0;
  for (const l of lines) {
    const fit = decide(rules, l);
    if (!fit || (only && (fit.classification !== only.classification || !ruleFits(only.pattern, l.description)))) continue;
    const rule = only ?? fit;
    const done = await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "classification"=${rule.classification},"classificationNote"=NULL,"classifiedByRuleId"=${rule.id},"classifiedBy"=${actor.id},"classifiedAt"=NOW()
      WHERE "id"=${l.id} AND "organizationId"=${actor.organizationId} AND "classification"='UNCLASSIFIED' AND "movementId" IS NULL`;
    if (!done) continue;
    await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${l.id},${actor.id},'CLASSIFY',${JSON.stringify({ before: "UNCLASSIFIED", after: rule.classification, ruleId: rule.id, rule: rule.pattern })}::jsonb)`;
    classified++;
  }
  return classified;
}

/** Statement import: the lines it has just stored are labelled by the account's rules (inside the import's transaction). */
export async function classifyNewLines(tx: DB, actor: Actor, accountId: string, ids: string[], source: "import" | "provider" = "import") {
  // B242: with the scrap trade off, saved rules (labels by the words of a transfer) are no longer applied to new lines
  if (!ids.length || !scrapOn()) return 0;
  const rules = await activeRules(tx, actor.organizationId, accountId);
  const classified = await apply(tx, actor, ids, rules, null);
  if (classified)
    await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_RULE_APPLY','AccountingAccount',${accountId},${JSON.stringify({ role: actor.role, result: "SUCCESS", source, classified })})`;
  return classified;
}

const RULE_COLS = Prisma.sql`r."id",r."accountId",a."name" AS "accountName",r."direction",r."pattern",r."classification",r."category",r."partyId",p."name" AS "partyName",r."createdAt",u."fullName" AS "createdByName"`;
const RULE_FROM = Prisma.sql`FROM "AccountingBankRule" r JOIN "AccountingAccount" a ON a."id"=r."accountId" AND a."organizationId"=r."organizationId" JOIN "User" u ON u."id"=r."createdBy" LEFT JOIN "AccountingParty" p ON p."id"=r."partyId" AND p."organizationId"=r."organizationId"`;

/** The rules that are on, with how many lines each one labelled. */
export async function list(db: DB, actor: Actor) {
  return db.$queryRaw<any[]>(Prisma.sql`SELECT ${RULE_COLS},
      (SELECT COUNT(*)::int FROM "AccountingBankTransaction" b WHERE b."organizationId"=r."organizationId" AND b."classifiedByRuleId"=r."id") AS lines
    ${RULE_FROM} WHERE r."organizationId"=${actor.organizationId} AND r."disabledAt" IS NULL ORDER BY a."name",r."direction",r."pattern" LIMIT 200`);
}

const one = async (db: DB, org: string, where: Prisma.Sql) =>
  (await db.$queryRaw<any[]>(Prisma.sql`SELECT ${RULE_COLS} ${RULE_FROM} WHERE r."organizationId"=${org} AND ${where}`))[0] ?? null;

/**
 * Save a rule (id made by the client, so a second press returns the same rule) and label the lines already waiting on that
 * account that it fits, the line it was made from included. A rule that is already on with the same label is returned as
 * it is; the same words with another label are refused (turn the old one off first).
 */
export async function create(tx: DB, actor: Actor, input: any) {
  requireScrap(actor.role); // B242: also refuses "lần sau tự nhận như vậy" sent with a one-press confirm
  const id = uuid(input?.id);
  const label = String(input?.classification ?? "");
  if (label === "PERSONAL")
    throw new AccountingError("Khoản riêng không tự phân loại theo quy tắc: mỗi dòng cần bạn xác nhận riêng.", 400, { code: "RULE_NO_PERSONAL" });
  if (!RULE_LABELS.includes(label)) throw new AccountingError("Chọn loại cho quy tắc.", 400);
  const direction = String(input?.direction ?? "");
  if (!FITS[direction]) throw new AccountingError("Chưa rõ quy tắc cho tiền vào hay tiền ra.", 400);
  if (!FITS[direction].includes(label))
    throw new AccountingError(direction === "IN" ? "Tiền vào không thể là chi phí, mua hàng hay tạm ứng." : "Tiền ra không thể là tiền nạp, doanh thu hay hoàn ứng.", 400);
  const pattern = fold(input?.pattern);
  if (pattern.length < 4 || pattern.length > 120)
    throw new AccountingError("Ghi cụm chữ có trong nội dung giao dịch, từ 4 đến 120 ký tự (ví dụ: phi sms).", 400, { code: "RULE_PATTERN" });
  const accounts = await tx.$queryRaw<any[]>`SELECT "id","type","holderType","name","bankName","accountLast4","statementKey","holderNote","bookTreatment","isActive","keeperUserId" FROM "AccountingAccount" WHERE "id"=${uuid(input?.accountId)} AND "organizationId"=${actor.organizationId}`;
  const account = accounts[0];
  if (!account) throw new AccountingError("Không tìm thấy tài khoản trong danh mục.", 404);
  if (account.type !== "BANK") throw new AccountingError("Quỹ tiền mặt không có sao kê ngân hàng.", 400);
  // the same privacy as labelling by hand: outside the SUPER_ADMIN, only the keeper of this account (người giữ tài khoản) makes its rules
  if (!seesPrivateDetail(actor.role) && !isKeptBy(account, actor.id)) throw keeperError();
  // optional defaults for the record a person confirms from a line this rule labelled (07/11/2026): purpose group and party
  const category = text(input?.category || "", 100, false) || null;
  let partyId: string | null = null;
  if (input?.partyId) {
    const party = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingParty" WHERE "id"=${uuid(input.partyId)} AND "organizationId"=${actor.organizationId} AND "isActive"=TRUE`;
    if (!party.length) throw new AccountingError("Đối tượng đã chọn không còn trong danh mục. Hãy chọn lại.", 400);
    partyId = party[0].id;
  }
  // A rule says what a line IS from its content. The account's own name, bank, number or holder sit on almost every line of
  // that account, so words made only of those would label all its lines alike: an account in a person's name carries company
  // business and the holder's own money side by side, and only its content (or the SUPER_ADMIN, line by line) tells them apart.
  const own = new Set(fold([account.name, account.bankName, account.accountLast4, account.statementKey, account.holderNote].filter(Boolean).join(" ")).split(" ").filter(Boolean));
  if (pattern.split(" ").every((w) => own.has(w)))
    throw new AccountingError(`Cụm “${pattern}” chỉ là tên, số hoặc chủ của tài khoản này nên sẽ khớp gần như mọi giao dịch của tài khoản. Chọn cụm chữ nói nội dung giao dịch (ví dụ: phi sms).`, 400, { code: "RULE_ACCOUNT_NAME_ONLY" });

  // one writer at a time per organisation: two presses or two tabs never save two rules
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"bank-rule:" + actor.organizationId}))) l`;
  const again = await one(tx, actor.organizationId, Prisma.sql`r."id"=${id}`);
  if (again) return { rule: again, already: true, classified: 0 };
  let fromLineId: string | null = null;
  if (input?.fromLineId) {
    const lines = await tx.$queryRaw<any[]>`SELECT "id","accountId","direction","description" FROM "AccountingBankTransaction" WHERE "id"=${uuid(input.fromLineId)} AND "organizationId"=${actor.organizationId} AND "visibility"='SHARED' AND "isSandbox"=FALSE`;
    const line = lines[0];
    if (!line) throw new AccountingError("Không tìm thấy giao dịch.", 404);
    if (line.accountId !== account.id || line.direction !== direction) throw new AccountingError("Quy tắc phải cùng tài khoản và cùng chiều tiền với giao dịch.", 400);
    if (!ruleFits(pattern, line.description)) throw new AccountingError(`Nội dung giao dịch không có cụm “${pattern}”. Sửa cụm chữ cho khớp.`, 400, { code: "RULE_PATTERN" });
    fromLineId = line.id;
  }
  const active = await one(tx, actor.organizationId, Prisma.sql`r."accountId"=${account.id} AND r."direction"=${direction} AND r."pattern"=${pattern} AND r."disabledAt" IS NULL`);
  if (active) {
    if (active.classification !== label)
      throw new AccountingError(`Đã có quy tắc “${pattern}” cho tài khoản này với loại khác. Tắt quy tắc đó trước.`, 409, { code: "RULE_EXISTS" });
    // the rule is already on: only the line the person pressed on is labelled by it (never other lines set back by hand)
    const classified = fromLineId ? await apply(tx, actor, [fromLineId], await activeRules(tx, actor.organizationId, account.id), active) : 0;
    return { rule: active, already: true, classified };
  }
  await tx.$executeRaw`INSERT INTO "AccountingBankRule" ("id","organizationId","accountId","direction","pattern","classification","category","partyId","fromLineId","createdBy") VALUES (${id},${actor.organizationId},${account.id},${direction},${pattern},${label},${category},${partyId},${fromLineId},${actor.id})`;
  const rule: Rule = { id, accountId: account.id, direction, pattern, classification: label, createdAt: new Date() };
  const waiting = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${actor.organizationId} AND "accountId"=${account.id} AND "direction"=${direction} AND ${WAITING} ORDER BY "date","id" LIMIT ${MAX_APPLY}`;
  const classified = await apply(tx, actor, waiting.map((w) => w.id), await activeRules(tx, actor.organizationId, account.id), rule);
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_RULE_CREATE','AccountingBankRule',${id},${JSON.stringify({ role: actor.role, result: "SUCCESS", accountId: account.id, direction, pattern, classification: label, category, partyId, fromLineId, classified })})`;
  return { rule: await one(tx, actor.organizationId, Prisma.sql`r."id"=${id}`), already: false, classified };
}

/** Turn a rule off: new lines are no longer labelled by it. Lines it labelled keep their label (each can still be undone). */
export async function disable(tx: DB, actor: Actor, ruleId: unknown) {
  const id = uuid(ruleId);
  const rows = await tx.$queryRaw<any[]>`SELECT "id","disabledAt" FROM "AccountingBankRule" WHERE "id"=${id} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy quy tắc.", 404);
  if (rows[0].disabledAt) return { already: true };
  await tx.$executeRaw`UPDATE "AccountingBankRule" SET "disabledAt"=NOW(),"disabledBy"=${actor.id} WHERE "id"=${id} AND "organizationId"=${actor.organizationId} AND "disabledAt" IS NULL`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_RULE_DISABLE','AccountingBankRule',${id},${JSON.stringify({ role: actor.role, result: "SUCCESS" })})`;
  return { already: false };
}
